/**
 * Elite Logistics Dispatch LLC - Intelligent Rate Confirmation Parser
 * Uses client-side PDF.js to extract digital text and intelligently parse
 * pickup, delivery, dates, brokerage company, contact, PO#, and rate.
 */

(function (window) {
  'use strict';

  const RateConParser = {
    isReady: false,

    init() {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdf.worker.min.js';
        this.isReady = true;
      }
    },

    async extractPdfText(blobOrFile) {
      if (!window.pdfjsLib) {
        throw new Error('PDF.js library is not loaded. Please ensure assets/vendor/pdf.min.js is present.');
      }
      if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdf.worker.min.js';
      }

      const buf = await blobOrFile.arrayBuffer();
      const pdf = await window.pdfjsLib.getDocument({ data: buf }).promise;
      const lines = [];

      for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const tc = await page.getTextContent();
        let cur = '', lastY = null;
        for (const it of tc.items) {
          const y = Math.round(it.transform[5]);
          if (lastY !== null && Math.abs(y - lastY) > 2) {
            lines.push(cur);
            cur = '';
          }
          cur += (cur && !cur.endsWith(' ') ? ' ' : '') + it.str;
          lastY = y;
        }
        if (cur) lines.push(cur);
      }

      return lines.join('\n');
    },

    rcWindow(text, labelRe, len = 350) {
      const m = text.match(labelRe);
      if (!m) return '';
      return text.slice(m.index, m.index + len);
    },

    rcCityState(win) {
      const m = win.match(/([A-Z][A-Za-z.'-]+(?: [A-Z][A-Za-z.'-]+){0,2}),\s*([A-Z]{2})\b/);
      return m ? `${m[1].trim()}, ${m[2]}` : '';
    },

    rcDate(win) {
      const m = win.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
      if (!m) return '';
      let y = m[3];
      if (y.length === 2) y = '20' + y;
      return `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    },

    parseRateConText(raw) {
      const text = String(raw || '').replace(/\u00a0/g, ' ');
      const out = {};

      // 1. Rate Extraction (Gross pay to carrier)
      const money = (s) => {
        const n = parseFloat(String(s).replace(/,/g, ''));
        return isNaN(n) ? null : n;
      };

      let rate = null;
      const ratePatterns = [
        /Total:\s*\$?\s*([\d,]+\.\d{2})/i,
        /(?:flat\s*rate|carrier\s*pay|total\s*rate|rate\s*total|gross\s*pay|carrier\s*rate)[:\s]*\$?\s*([\d,]+\.\d{2})/i,
        /\bRate\b[^\$\n]{0,40}\$\s*([\d,]+\.\d{2})/i,
        /Line\s*Haul[^\$\n]{0,60}\$\s*([\d,]+\.\d{2})/i,
        /Agreed\s*Amount[^\$\n]{0,40}\$\s*([\d,]+\.\d{2})/i
      ];

      for (const re of ratePatterns) {
        const m = text.match(re);
        if (m) {
          rate = money(m[1]);
          if (rate && rate >= 50) break;
        }
      }

      if (!rate) {
        const allMoney = [...text.matchAll(/\$\s*([\d,]+\.\d{2})/g)]
          .map(x => money(x[1]))
          .filter(n => n && n >= 150 && n <= 35000);
        if (allMoney.length) rate = Math.max(...allMoney);
      }

      if (rate) out.rate = rate;

      // 2. Pickup & Delivery Location + Dates
      const puWin = this.rcWindow(text, /pick[\s-]*up\s*location|pickup|shipper|origin|load\s*at/i, 380);
      const dlWin = this.rcWindow(text, /delivery\s*location|consignee|destination|deliver\s*to|unload\s*at/i, 380);

      const from = this.rcCityState(puWin);
      if (from) out.from = from;

      const to = this.rcCityState(dlWin);
      if (to) out.to = to;

      const pd = this.rcDate(puWin);
      if (pd) out.pickupDate = pd;

      const dd = this.rcDate(dlWin);
      if (dd) out.deliveryDate = dd;

      // 3. Brokerage Name
      const KNOWN_BROKERS = [
        [/TOTAL QUALITY LOGISTICS|\bTQL\b/i, 'Total Quality Logistics'],
        [/C\.?H\.? ROBINSON/i, 'C.H. Robinson'],
        [/J\.?B\.? HUNT/i, 'J.B. Hunt'],
        [/COYOTE LOGISTICS/i, 'Coyote Logistics'],
        [/ECHO GLOBAL/i, 'Echo Global Logistics'],
        [/ARRIVE LOGISTICS/i, 'Arrive Logistics'],
        [/LANDSTAR/i, 'Landstar'],
        [/XPO/i, 'XPO Logistics'],
        [/UBER FREIGHT/i, 'Uber Freight'],
        [/GLOBALTRANZ/i, 'GlobalTranz'],
        [/SCHNEIDER/i, 'Schneider FreightPower'],
        [/WERNER/i, 'Werner Logistics'],
        [/ARMSTRONG/i, 'Armstrong Transport'],
        [/NOLAN TRANSPORTATION|\bNTG\b/i, 'Nolan Transportation Group (NTG)'],
        [/MEGACORP/i, 'MegaCorp Logistics'],
        [/CONVOY/i, 'Convoy Logistics']
      ];

      for (const [re, name] of KNOWN_BROKERS) {
        if (re.test(text)) {
          out.broker = name;
          break;
        }
      }

      if (!out.broker) {
        const m = text.match(/(?:brokerage|broker|customer)[:\s]+([A-Za-z0-9 &.'-]{3,50}?(?:LLC|INC|INC\.|LTD|CORP)?)\s*(?:\n|$)/i);
        if (m) out.broker = m[1].trim();
      }

      if (!out.broker) {
        const lines = text.split('\n').slice(0, 16);
        for (const ln of lines) {
          const t = ln.trim();
          if (t.length >= 4 && t.length <= 55 && /^[A-Z0-9 &.'-]+$/.test(t) &&
              /(LOGISTICS|FREIGHT|TRANSPORT|BROKER|TRUCKING|SOLUTIONS|CARRIER)/.test(t) &&
              !/RATE CONFIRMATION|BILL OF LADING|LOAD TENDER/.test(t)) {
            out.broker = t.replace(/\w\S*/g, w => w[0] + w.slice(1).toLowerCase());
            break;
          }
        }
      }

      // 4. Broker Contact (Name · Phone · Email)
      const contactWin = this.rcWindow(text, /contact\s*info|carrier\s*sales|broker\s*contact|dispatcher|agent/i, 450) || text.slice(0, 950);
      const emailM = contactWin.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
      const phoneM = contactWin.match(/(?:1[-.\s])?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}(?:\s*(?:x|ext\.?)\s*\d+)?/i);
      const GENERIC = /^(name|phone|email|fax|address|terms|office|staffed|rate|confirmation|contact|info|load|total|pick|delivery|carrier|ensure|prompt|submit|location|date|time|number|quick|standard|methods|the|and|for|your|this|that|please|note|billing|payable)$/i;

      let personM = null;
      for (const m of contactWin.matchAll(/\b([A-Z][a-z]{2,})\s+([A-Z][a-z]{2,})\b/g)) {
        if (!GENERIC.test(m[1]) && !GENERIC.test(m[2])) {
          personM = m;
          break;
        }
      }

      const parts = [];
      if (personM) parts.push(`${personM[1]} ${personM[2]}`);
      if (phoneM) parts.push(phoneM[0].replace(/\s+/g, ' ').trim());
      if (emailM) parts.push(emailM[0]);

      if (parts.length && !/elite|prezidential/i.test(parts.join(' '))) {
        out.brokerContact = parts.join(' · ');
      }

      // 5. Load / PO Number
      const numM = text.match(/PO#\s*([A-Z0-9-]{3,})/i) ||
                   text.match(/(?:load|order|shipment|reference|ref|pro)\s*(?:#|no\.?|number)?\s*[:#]\s*([A-Z0-9-]{4,})/i);
      if (numM) out.num = numM[1].trim();

      return out;
    },

    applyToForm(data) {
      const filled = [];

      const setField = (id, val, name) => {
        if (!val) return;
        const el = document.getElementById(id);
        if (!el) return;
        el.value = val;
        el.classList.add('autofilled');
        setTimeout(() => el.classList.remove('autofilled'), 3000);
        filled.push(name);
      };

      if (data.num) setField('load-id', data.num, `Load #${data.num}`);
      if (data.broker) setField('load-broker', data.broker, 'Brokerage');
      if (data.brokerContact) setField('load-broker-contact', data.brokerContact, 'Broker Contact');
      if (data.from) setField('load-origin', data.from, 'Pickup Location');
      if (data.to) setField('load-dest', data.to, 'Delivery Location');
      if (data.pickupDate) setField('load-pickup-date', data.pickupDate, 'Pickup Date');
      if (data.deliveryDate) setField('load-delivery-date', data.deliveryDate, 'Delivery Date');

      if (data.rate) {
        setField('load-rate', Number(data.rate).toFixed(2), `Rate ($${Number(data.rate).toLocaleString()})`);
        // Recalculate fee
        const inputRate = document.getElementById('load-rate');
        if (inputRate) {
          inputRate.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }

      return filled;
    },

    async processFile(file) {
      if (!file) throw new Error('No file provided');
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        throw new Error('Auto-fill requires a digital PDF Rate Confirmation.');
      }

      const text = await this.extractPdfText(file);
      if (!text || text.trim().length < 35) {
        throw new Error('No readable text found in this PDF. It appears to be an image or scan.');
      }

      const parsed = this.parseRateConText(text);
      const filled = this.applyToForm(parsed);
      return { parsed, filled };
    }
  };

  // Auto-init on script load
  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => RateConParser.init());
  }

  window.RateConParser = RateConParser;
})(window);
