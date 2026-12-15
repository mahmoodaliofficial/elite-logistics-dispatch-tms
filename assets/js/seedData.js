/**
 * Elite Logistics Dispatch TMS - Synthetic Demo Dataset
 */

const SEED_DATA = {
  market: {
    van: 3.01,
    reefer: 3.62,
    flatbed: 3.61,
    diesel: 3.89,
    asOf: "Demo Data"
  },
  mobileAccess: {
    pin: "000000",
    port: 4173,
    url: "http://localhost:4173"
  },
  notes: [
    {
      id: "note-demo-01",
      title: "Apex Freight Demo LLC",
      text: "MC: 000000 | DOT: 0000000\nEquipment: 53ft Dry Van & Reefer\nDispatch Contact: Demo Dispatcher (555) 010-2026\nEmail: dispatch@example.com",
      updated: "Demo"
    }
  ],
  invoices: [
    {
      id: "INV-0001",
      date: "2026-10-01",
      dueDate: "2026-10-08",
      status: "Paid",
      clientCompany: "Apex Freight Demo LLC",
      clientContact: "Alex Morgan (555) 010-2026",
      clientAddress: "100 Commerce Way, Chicago, IL 60601",
      clientEmail: "billing@example.com",
      clientCc: "accounting@example.com",
      issuedBy: { name: "Demo Dispatcher", dept: "Dispatch Department" },
      routes: [
        { from: "Chicago, IL", to: "Dallas, TX", rate: 2450, feePct: 8, fee: 196 },
        { from: "Dallas, TX", to: "Atlanta, GA", rate: 2100, feePct: 8, fee: 168 }
      ],
      totalRate: 4550,
      totalFee: 364,
      notes: "Thank you for your business."
    }
  ],
  loads: [
    {
      id: "LD-0101",
      broker: "Sample Logistics Brokerage",
      origin: "Chicago, IL",
      destination: "Dallas, TX",
      pickupDate: "2026-10-12",
      deliveryDate: "2026-10-14",
      miles: 967,
      rate: 2450,
      feePct: 8,
      fee: 196,
      driver: "Demo Driver",
      truck: "TRK-101",
      status: "In transit",
      syncStatus: "synced"
    },
    {
      id: "LD-0102",
      broker: "Midwest Freight Partners",
      origin: "Atlanta, GA",
      destination: "Charlotte, NC",
      pickupDate: "2026-10-10",
      deliveryDate: "2026-10-11",
      miles: 245,
      rate: 950,
      feePct: 8,
      fee: 76,
      driver: "Demo Driver",
      truck: "TRK-102",
      status: "Delivered",
      syncStatus: "synced"
    }
  ]
};

window.SEED_DATA = SEED_DATA;
