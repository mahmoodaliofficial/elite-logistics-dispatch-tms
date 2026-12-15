/**
 * Elite Logistics Dispatch LLC - Luxury Horology & 3D Celestial Globe Engine
 * Exact 100% Replication of Swiss Chronometers & Luminous Celestial Earth
 */

(function(window) {
  'use strict';

  const LuxuryUI = {
    globe: null,
    scene: null,
    camera: null,
    renderer: null,
    animFrameId: null,
    dustCanvas: null,
    dustCtx: null,
    dustParticles: [],
    arcs: [],
    particlesAlongArcs: [],
    isUserInteracting: false,
    velX: 0,
    velY: 0,

    init() {
      console.log('[LuxuryUI] Bootstrapping Ultra-Luxury Horology & 3D Globe...');
      this.initGoldDust();
      this.initSwissDials();
      this.init3DGlobe();
      this.bindEvents();
    },

    // =========================================================================
    // 1. GOLDEN STARDUST & AMBIENT SPARKLES CANVAS (LIGHTWEIGHT 60FPS)
    // =========================================================================
    initGoldDust() {
      const canvas = document.getElementById('gold-dust-canvas');
      if (!canvas) return;
      this.dustCanvas = canvas;
      this.dustCtx = canvas.getContext('2d');

      const resize = () => {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
      };
      resize();
      window.addEventListener('resize', resize);

      // 32 Lightweight golden embers & stardust specks (zero-lag hardware composited)
      const count = 32;
      this.dustParticles = [];
      for (let i = 0; i < count; i++) {
        this.dustParticles.push({
          x: Math.random() * canvas.width,
          y: Math.random() * canvas.height,
          radius: Math.random() * 1.8 + 0.6,
          alpha: Math.random() * 0.7 + 0.2,
          speedY: -(Math.random() * 0.25 + 0.06),
          speedX: (Math.random() - 0.5) * 0.15,
          pulseSpeed: Math.random() * 0.02 + 0.01,
          pulseVal: Math.random() * Math.PI * 2,
          color: Math.random() > 0.35 ? 'rgba(250, 204, 21,' : 'rgba(254, 240, 138,'
        });
      }

      let isScrolling = false;
      let scrollTimer = null;
      window.addEventListener('scroll', () => {
        isScrolling = true;
        if (scrollTimer) clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => { isScrolling = false; }, 80);
      }, { passive: true });

      const animateDust = () => {
        requestAnimationFrame(animateDust);
        if (isScrolling) return; // Skip during fast scroll for 100% butter-smooth 60fps scrolling

        const ctx = this.dustCtx;
        const w = this.dustCanvas.width;
        const h = this.dustCanvas.height;
        ctx.clearRect(0, 0, w, h);

        for (let p of this.dustParticles) {
          p.y += p.speedY;
          p.x += p.speedX;
          p.pulseVal += p.pulseSpeed;
          const currentAlpha = Math.max(0.08, Math.min(0.92, p.alpha + Math.sin(p.pulseVal) * 0.3));

          if (p.y < -10) p.y = h + 10;
          if (p.x < -10) p.x = w + 10;
          if (p.x > w + 10) p.x = -10;

          // Crisp core particle (no expensive shadowBlur filter)
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = p.color + ' ' + currentAlpha + ')';
          ctx.fill();

          // Gentle ambient aura (second soft circle, 0ms CPU time)
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = p.color + ' ' + (currentAlpha * 0.35) + ')';
          ctx.fill();
        }
      };
      animateDust();
    },

    // =========================================================================
    // 2. SWISS LUXURY WATCH CHRONOMETERS (REVENUE & EFFICIENCY DIALS)
    // =========================================================================
    initSwissDials() {
      // Inject authentic Swiss 60-minute tick chapter rings with 12 hour pips
      const injectChapterRing = (containerId) => {
        const el = document.getElementById(containerId);
        if (!el || el.querySelector('.dial-chapter-svg')) return;
        let svg = '<svg class="dial-chapter-svg" viewBox="0 0 200 200" style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 2;">';
        for (let i = 0; i < 60; i++) {
          const rad = (i * 6) * Math.PI / 180;
          const isMajor = (i % 5 === 0);
          const r1 = isMajor ? 82 : 88;
          const r2 = 94;
          const x1 = (100 + r1 * Math.sin(rad)).toFixed(2);
          const y1 = (100 - r1 * Math.cos(rad)).toFixed(2);
          const x2 = (100 + r2 * Math.sin(rad)).toFixed(2);
          const y2 = (100 - r2 * Math.cos(rad)).toFixed(2);
          const stroke = isMajor ? 'rgba(250, 204, 21, 0.95)' : 'rgba(255, 255, 255, 0.35)';
          const width = isMajor ? '1.8' : '0.9';
          svg += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}" />`;
          if (isMajor) {
            const px = (100 + 76 * Math.sin(rad)).toFixed(2);
            const py = (100 - 76 * Math.cos(rad)).toFixed(2);
            svg += `<circle cx="${px}" cy="${py}" r="1.5" fill="#fde047" />`;
          }
        }
        svg += '</svg>';
        el.insertAdjacentHTML('afterbegin', svg);
      };

      injectChapterRing('rev-dial-inner');
      injectChapterRing('eff-dial-inner');

      // Inject 12 Precision 3D Screw Rivets around the Bezel
      const injectBezelRivets = () => {
        document.querySelectorAll('.swiss-bezel').forEach(bezelEl => {
          if (bezelEl.querySelector('.bezel-rivet')) return;
          const r = 104; // circle of rivets around 224px diameter bezel
          for (let i = 0; i < 12; i++) {
            const angle = (i * 30) * Math.PI / 180;
            const cx = (112 + r * Math.sin(angle)).toFixed(1);
            const cy = (112 - r * Math.cos(angle)).toFixed(1);
            const rivet = document.createElement('div');
            rivet.className = 'bezel-rivet';
            rivet.style.cssText = `position: absolute; left: ${cx}px; top: ${cy}px; transform: translate(-50%, -50%); width: 5.5px; height: 5.5px; border-radius: 50%; background: radial-gradient(circle at 35% 35%, #ffffff 0%, #dfb76c 45%, #78481e 100%); box-shadow: inset 0 1px 1px rgba(255,255,255,0.9), 0 1px 3px rgba(0,0,0,0.95); z-index: 12; pointer-events: none;`;
            bezelEl.appendChild(rivet);
          }
        });
      };
      injectBezelRivets();

      // Poised at exact 10:10 Swiss watchmaker display pose
      const updateHands = () => {
        const now = new Date();
        const ms = now.getMilliseconds();
        const secs = now.getSeconds() + ms / 1000;

        // Revenue Watch Dial (Poised at 10:10 framing MICRO-ENG, leaving $4.5M clear)
        const revHourHand = document.getElementById('rev-hand-hour');
        const revMinHand = document.getElementById('rev-hand-min');

        if (revHourHand) {
          const microHour = Math.sin(secs * 0.4) * 0.5;
          revHourHand.style.transform = `rotate(${-58 + microHour}deg)`;
        }
        if (revMinHand) {
          const microMin = Math.cos(secs * 0.4) * 0.5;
          revMinHand.style.transform = `rotate(${58 + microMin}deg)`;
        }

        // Efficiency Watch Dial (Poised at 10:10 framing MICRO-ENG, leaving 98.5% clear)
        const effHourHand = document.getElementById('eff-hand-hour');
        const effMinHand = document.getElementById('eff-hand-min');

        if (effHourHand) {
          const microHour = Math.sin(secs * 0.4 + 1.2) * 0.5;
          effHourHand.style.transform = `rotate(${-58 + microHour}deg)`;
        }
        if (effMinHand) {
          const microMin = Math.cos(secs * 0.4 + 1.2) * 0.5;
          effMinHand.style.transform = `rotate(${58 + microMin}deg)`;
        }

        requestAnimationFrame(updateHands);
      };
      requestAnimationFrame(updateHands);
    },

    // =========================================================================
    // 3. 3D CELESTIAL EARTH GLOBE WITH DYNAMIC ANIMATIONS & RADAR (THREE.JS)
    // =========================================================================
    init3DGlobe() {
      const container = document.getElementById('globe-3d-canvas-container');
      this.isGlobeVisible = true;

      // High-performance Visibility Observer (Pauses WebGL when scrolled out of view or tabbed away)
      if ('IntersectionObserver' in window && container) {
        const obs = new IntersectionObserver((entries) => {
          for (let entry of entries) {
            this.isGlobeVisible = entry.isIntersecting && (!window.App || window.App.currentTab === 'tab-dashboard');
          }
        }, { threshold: 0.05 });
        obs.observe(container);
      }
      if (!container || typeof THREE === 'undefined') {
        console.warn('[LuxuryUI] Container or Three.js missing.');
        return;
      }

      const width = container.clientWidth || 560;
      const height = container.clientHeight || 420;

      // 1. Scene & Perspective Camera
      const scene = new THREE.Scene();
      this.scene = scene;

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 1000);
      camera.position.set(0, 0, 222);
      this.camera = camera;

      // 2. High Performance WebGL Renderer
      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(1.0); // 1.0 for instant 60fps lightweight performance
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.4;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      this.renderer = renderer;

      // 3. Globe Root Group & Floating Pivot
      const globeGroup = new THREE.Group();
      scene.add(globeGroup);
      this.globe = globeGroup;

      // Initial Cinematic Tilt
      globeGroup.rotation.x = 0.26;
      globeGroup.rotation.y = -1.50;

      const globeRadius = 64;

      // 4. Luminous Earth Sphere Texture & Material (with zero-CORS procedural fallback)
      function createProceduralEarthTexture() {
        const c = document.createElement('canvas');
        c.width = 1024;
        c.height = 512;
        const ctx = c.getContext('2d');
        const oceanGrad = ctx.createLinearGradient(0, 0, 0, 512);
        oceanGrad.addColorStop(0, '#040b18');
        oceanGrad.addColorStop(0.3, '#0b1d3a');
        oceanGrad.addColorStop(0.5, '#122c54');
        oceanGrad.addColorStop(0.7, '#0b1d3a');
        oceanGrad.addColorStop(1, '#040b18');
        ctx.fillStyle = oceanGrad;
        ctx.fillRect(0, 0, 1024, 512);

        ctx.fillStyle = 'rgba(234, 179, 8, 0.28)';
        for (let i = 0; i < 450; i++) {
          const x = (Math.sin(i * 137.5) * 0.5 + 0.5) * 1024;
          const y = (Math.cos(i * 73.1) * 0.5 + 0.5) * 512;
          const r = (Math.sin(i) * 0.5 + 0.5) * 2.5 + 1;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        const tex = new THREE.CanvasTexture(c);
        tex.needsUpdate = true;
        return tex;
      }

      const textureLoader = new THREE.TextureLoader();
      let nightTexture;
      if (window.location.protocol === 'file:') {
        nightTexture = createProceduralEarthTexture();
      } else {
        nightTexture = textureLoader.load(
          'assets/textures/earth-night.jpg',
          (tex) => {
            tex.anisotropy = 8;
            renderer.render(scene, camera);
          },
          undefined,
          (err) => {
            console.warn('[Globe] Texture CORS issue, using procedural canvas texture:', err);
            const fallbackTex = createProceduralEarthTexture();
            if (typeof earthMat !== 'undefined') {
              earthMat.map = fallbackTex;
              earthMat.emissiveMap = fallbackTex;
              earthMat.needsUpdate = true;
            }
            renderer.render(scene, camera);
          }
        );
      }

      // Earth Mesh with Sapphire Oceans & Glowing Amber Cities
      const earthGeo = new THREE.SphereGeometry(globeRadius, 64, 64);
      const earthMat = new THREE.MeshStandardMaterial({
        map: nightTexture,
        roughness: 0.48,
        metalness: 0.22,
        color: new THREE.Color(0x3568a8),
        emissive: new THREE.Color(0x1a3560),
        emissiveMap: nightTexture,
        emissiveIntensity: 1.35
      });
      const earthMesh = new THREE.Mesh(earthGeo, earthMat);
      globeGroup.add(earthMesh);

      // Deep Ocean Luminous Core Underlay
      const oceanGeo = new THREE.SphereGeometry(globeRadius - 0.4, 48, 48);
      const oceanMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0x0a1c38),
        transparent: true,
        opacity: 0.96
      });
      globeGroup.add(new THREE.Mesh(oceanGeo, oceanMat));

      // 5. Breathing Atmospheric Outer Halo (Pulsing Cyan/Gold Aura)
      const atmosGeo = new THREE.SphereGeometry(globeRadius * 1.16, 48, 48);
      const atmosVertex = `
        varying vec3 vNormal;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `;
      const atmosFragment = `
        varying vec3 vNormal;
        uniform float uTime;
        void main() {
          float pulse = 0.05 * sin(uTime * 1.5);
          float intensity = pow(0.70 + pulse - dot(vNormal, vec3(0.0, 0.0, 1.0)), 2.3);
          vec3 cyanGlow = vec3(0.24, 0.78, 1.0);
          vec3 goldGlow = vec3(1.0, 0.86, 0.35);
          vec3 glowColor = mix(cyanGlow, goldGlow, 0.35);
          gl_FragColor = vec4(glowColor, intensity * 1.15);
        }
      `;
      const atmosUniforms = { uTime: { value: 0.0 } };
      const atmosMat = new THREE.ShaderMaterial({
        vertexShader: atmosVertex,
        fragmentShader: atmosFragment,
        uniforms: atmosUniforms,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        transparent: true
      });
      const atmosMesh = new THREE.Mesh(atmosGeo, atmosMat);
      scene.add(atmosMesh);

      // =======================================================================
      // 6. ROTATING TELEMETRY ORBITAL RINGS & SATELLITE BEACONS
      // =======================================================================
      const orbitGroup1 = new THREE.Group();
      orbitGroup1.rotation.x = Math.PI * 0.36;
      orbitGroup1.rotation.y = Math.PI * 0.14;
      globeGroup.add(orbitGroup1);

      const orbitCurve1 = new THREE.EllipseCurve(0, 0, globeRadius * 1.32, globeRadius * 1.32, 0, 2 * Math.PI, false, 0);
      const orbitPoints1 = orbitCurve1.getPoints(120);
      const orbitGeo1 = new THREE.BufferGeometry().setFromPoints(orbitPoints1.map(p => new THREE.Vector3(p.x, p.y, 0)));
      const orbitMat1 = new THREE.LineBasicMaterial({
        color: 0xdfb76c,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending
      });
      const orbitLine1 = new THREE.Line(orbitGeo1, orbitMat1);
      orbitGroup1.add(orbitLine1);

      // Orbit 1 Satellites
      const satGeo = new THREE.OctahedronGeometry(1.4, 0);
      const satMat1 = new THREE.MeshBasicMaterial({ color: 0xfff08a });
      const satMesh1 = new THREE.Mesh(satGeo, satMat1);
      orbitGroup1.add(satMesh1);

      const satMesh2 = new THREE.Mesh(satGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      orbitGroup1.add(satMesh2);

      // Orbit Ring 2 (Opposite Inclination)
      const orbitGroup2 = new THREE.Group();
      orbitGroup2.rotation.x = -Math.PI * 0.32;
      orbitGroup2.rotation.y = -Math.PI * 0.20;
      globeGroup.add(orbitGroup2);

      const orbitCurve2 = new THREE.EllipseCurve(0, 0, globeRadius * 1.48, globeRadius * 1.48, 0, 2 * Math.PI, false, 0);
      const orbitPoints2 = orbitCurve2.getPoints(120);
      const orbitGeo2 = new THREE.BufferGeometry().setFromPoints(orbitPoints2.map(p => new THREE.Vector3(p.x, p.y, 0)));
      const orbitMat2 = new THREE.LineBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.40,
        blending: THREE.AdditiveBlending
      });
      const orbitLine2 = new THREE.Line(orbitGeo2, orbitMat2);
      orbitGroup2.add(orbitLine2);

      const satMesh3 = new THREE.Mesh(satGeo, new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      orbitGroup2.add(satMesh3);

      // =======================================================================
      // 7. LIGHTING SETUP
      // =======================================================================
      const ambientLight = new THREE.AmbientLight(0xffffff, 0.9);
      scene.add(ambientLight);

      const dirLight1 = new THREE.DirectionalLight(0xfffaed, 2.0);
      dirLight1.position.set(130, 95, 170);
      scene.add(dirLight1);

      const dirLight2 = new THREE.DirectionalLight(0x38bdf8, 1.25);
      dirLight2.position.set(-150, -70, -100);
      scene.add(dirLight2);

      // =======================================================================
      // 8. LOGISTICS HUBS WITH ANIMATED RADAR RIPPLE RINGS
      // =======================================================================
      const hubs = [
        // US Core Interstate Freight Hubs (Heavy Focus)
        { name: 'Chicago', lat: 41.8781, lon: -87.6298, isUS: true, pulseSpeed: 0.024 },
        { name: 'Dallas', lat: 32.7767, lon: -96.7970, isUS: true, pulseSpeed: 0.022 },
        { name: 'Atlanta', lat: 33.7490, lon: -84.3880, isUS: true, pulseSpeed: 0.026 },
        { name: 'New York', lat: 40.7128, lon: -74.0060, isUS: true, pulseSpeed: 0.020 },
        { name: 'Los Angeles', lat: 34.0522, lon: -118.2437, isUS: true, pulseSpeed: 0.023 },
        { name: 'Denver', lat: 39.7392, lon: -104.9903, isUS: true, pulseSpeed: 0.021 },
        { name: 'Seattle', lat: 47.6062, lon: -122.3321, isUS: true, pulseSpeed: 0.019 },
        { name: 'Miami', lat: 25.7617, lon: -80.1918, isUS: true, pulseSpeed: 0.025 },
        { name: 'Indianapolis', lat: 39.7684, lon: -86.1581, isUS: true, pulseSpeed: 0.027 },
        { name: 'Detroit', lat: 42.3314, lon: -83.0458, isUS: true, pulseSpeed: 0.022 },
        { name: 'Allentown', lat: 40.6084, lon: -75.4902, isUS: true, pulseSpeed: 0.024 },
        // International Gateways
        { name: 'London', lat: 51.5074, lon: -0.1278, isUS: false, pulseSpeed: 0.018 },
        { name: 'Frankfurt', lat: 50.1109, lon: 8.6821, isUS: false, pulseSpeed: 0.020 },
        { name: 'Paris', lat: 48.8566, lon: 2.3522, isUS: false, pulseSpeed: 0.019 },
        { name: 'Dubai', lat: 25.2048, lon: 55.2708, isUS: false, pulseSpeed: 0.021 },
        { name: 'Tokyo', lat: 35.6762, lon: 139.6503, isUS: false, pulseSpeed: 0.018 },
        { name: 'Singapore', lat: 1.3521, lon: 103.8198, isUS: false, pulseSpeed: 0.020 }
      ];

      const latLonToVec3 = (lat, lon, r) => {
        const phi = (90 - lat) * (Math.PI / 180);
        const theta = (lon + 180) * (Math.PI / 180);
        return new THREE.Vector3(
          -r * Math.sin(phi) * Math.cos(theta),
          r * Math.cos(phi),
          r * Math.sin(phi) * Math.sin(theta)
        );
      };

      const hubRipples = [];
      const hubDotGeo = new THREE.SphereGeometry(1.25, 12, 12);
      const hubDotMatGold = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const hubDotMatCyan = new THREE.MeshBasicMaterial({ color: 0x67e8f9 });

      hubs.forEach((h, hIdx) => {
        const pos = latLonToVec3(h.lat, h.lon, globeRadius + 0.35);

        // Solid Hub Center Node
        const dotMesh = new THREE.Mesh(hubDotGeo, h.isUS ? hubDotMatGold : hubDotMatCyan);
        dotMesh.position.copy(pos);
        globeGroup.add(dotMesh);

        // Outer Glow Beacon Ring
        const ringGeo = new THREE.RingGeometry(1.0, 1.8, 20);
        const ringMat1 = new THREE.MeshBasicMaterial({
          color: h.isUS ? 0xfacc15 : 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending
        });
        const ringMesh1 = new THREE.Mesh(ringGeo, ringMat1);
        ringMesh1.position.copy(pos);
        ringMesh1.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ringMesh1);

        // Secondary Staggered Radar Ripple Ring
        const ringMat2 = new THREE.MeshBasicMaterial({
          color: h.isUS ? 0xfff08a : 0x7dd3fc,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.6,
          blending: THREE.AdditiveBlending
        });
        const ringMesh2 = new THREE.Mesh(ringGeo, ringMat2);
        ringMesh2.position.copy(pos);
        ringMesh2.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ringMesh2);

        hubRipples.push({
          mesh1: ringMesh1,
          mat1: ringMat1,
          mesh2: ringMesh2,
          mat2: ringMat2,
          progress1: (hIdx * 0.15) % 1.0,
          progress2: ((hIdx * 0.15) + 0.5) % 1.0,
          speed: h.pulseSpeed
        });
      });

      // =======================================================================
      // 9. HIGHWAY FREIGHT CORRIDORS WITH STREAMING LASER COMETS & TAILS
      // =======================================================================
      const routes = [
        // US Major Freight Lanes
        ['Chicago', 'Dallas'],
        ['Indianapolis', 'Denver'],
        ['Detroit', 'Allentown'],
        ['Los Angeles', 'Dallas'],
        ['Dallas', 'Atlanta'],
        ['Atlanta', 'New York'],
        ['New York', 'Chicago'],
        ['Seattle', 'Denver'],
        ['Los Angeles', 'Seattle'],
        ['Miami', 'Atlanta'],
        ['Chicago', 'Atlanta'],
        // International Express Corridors
        ['New York', 'London'],
        ['Chicago', 'Frankfurt'],
        ['London', 'Paris'],
        ['Frankfurt', 'Dubai'],
        ['Paris', 'Dallas'],
        ['Dubai', 'Singapore'],
        ['Frankfurt', 'Tokyo']
      ];

      const hubMap = new Map();
      hubs.forEach(h => hubMap.set(h.name, h));

      this.arcs = [];
      this.particlesAlongArcs = [];

      routes.forEach(([fromName, toName], idx) => {
        const from = hubMap.get(fromName);
        const to = hubMap.get(toName);
        if (!from || !to) return;

        const startVec = latLonToVec3(from.lat, from.lon, globeRadius);
        const endVec = latLonToVec3(to.lat, to.lon, globeRadius);

        const distance = startVec.distanceTo(endVec);
        const arcHeight = Math.min(26, distance * 0.32);

        const midVec = new THREE.Vector3().addVectors(startVec, endVec).multiplyScalar(0.5);
        midVec.normalize().multiplyScalar(globeRadius + arcHeight);

        const curve = new THREE.QuadraticBezierCurve3(startVec, midVec, endVec);
        const curvePoints = curve.getPoints(60);
        const curveGeo = new THREE.BufferGeometry().setFromPoints(curvePoints);

        // Core Golden Laser Beam
        const curveMat = new THREE.LineBasicMaterial({
          color: (idx % 3 === 0) ? 0xfef08a : 0xfacc15,
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending
        });
        const line = new THREE.Line(curveGeo, curveMat);
        globeGroup.add(line);

        // Streaming Laser Comet with 3 Tail Particles (Cargo in Transit)
        const cometGroup = [];

        // Head (Incandescent Core)
        const headGeo = new THREE.SphereGeometry(1.4, 10, 10);
        const headMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const headMesh = new THREE.Mesh(headGeo, headMat);
        globeGroup.add(headMesh);
        cometGroup.push({ mesh: headMesh, offset: 0, scale: 1.0 });

        // Tail 1
        const tail1Geo = new THREE.SphereGeometry(1.1, 8, 8);
        const tail1Mat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending });
        const tail1Mesh = new THREE.Mesh(tail1Geo, tail1Mat);
        globeGroup.add(tail1Mesh);
        cometGroup.push({ mesh: tail1Mesh, offset: 0.016, scale: 0.85 });

        // Tail 2
        const tail2Geo = new THREE.SphereGeometry(0.85, 8, 8);
        const tail2Mat = new THREE.MeshBasicMaterial({ color: 0xeab308, transparent: true, opacity: 0.50, blending: THREE.AdditiveBlending });
        const tail2Mesh = new THREE.Mesh(tail2Geo, tail2Mat);
        globeGroup.add(tail2Mesh);
        cometGroup.push({ mesh: tail2Mesh, offset: 0.032, scale: 0.65 });

        // Tail 3
        const tail3Geo = new THREE.SphereGeometry(0.65, 8, 8);
        const tail3Mat = new THREE.MeshBasicMaterial({ color: 0xb45309, transparent: true, opacity: 0.30, blending: THREE.AdditiveBlending });
        const tail3Mesh = new THREE.Mesh(tail3Geo, tail3Mat);
        globeGroup.add(tail3Mesh);
        cometGroup.push({ mesh: tail3Mesh, offset: 0.048, scale: 0.45 });

        this.particlesAlongArcs.push({
          curve: curve,
          comet: cometGroup,
          progress: (idx * 0.08) % 1.0,
          speed: 0.0035 + (idx % 4) * 0.0012
        });
      });

      // =======================================================================
      // 10. INTERACTIVE DRAG WITH INERTIAL MOMENTUM
      // =======================================================================
      let isDragging = false;
      let prevMouseX = 0;
      let prevMouseY = 0;

      container.addEventListener('mousedown', (e) => {
        isDragging = true;
        this.isUserInteracting = true;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;
        this.velX = 0;
        this.velY = 0;
      });

      window.addEventListener('mouseup', () => {
        isDragging = false;
        setTimeout(() => { this.isUserInteracting = false; }, 2500);
      });

      window.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        const deltaX = e.clientX - prevMouseX;
        const deltaY = e.clientY - prevMouseY;
        prevMouseX = e.clientX;
        prevMouseY = e.clientY;

        this.velX = deltaX * 0.0055;
        this.velY = deltaY * 0.0055;

        globeGroup.rotation.y += this.velX;
        globeGroup.rotation.x += this.velY;
        globeGroup.rotation.x = Math.max(-0.75, Math.min(0.75, globeGroup.rotation.x));
      });

      // Wheel Zoom
      container.addEventListener('wheel', (e) => {
        e.preventDefault();
        camera.position.z += e.deltaY * 0.12;
        camera.position.z = Math.max(160, Math.min(300, camera.position.z));
      }, { passive: false });

      // =======================================================================
      // 11. 60FPS CINEMATIC MULTI-LAYER ANIMATION LOOP
      // =======================================================================
      let clockTime = 0;
      let satAngle1 = 0;
      let satAngle2 = Math.PI;
      let satAngle3 = 0.5;

      const animate = () => {
        this.animFrameId = requestAnimationFrame(animate);

        // Instant performance check: if offscreen or on other tabs, skip 100% of WebGL calculations!
        if (!this.isGlobeVisible || (window.App && window.App.currentTab !== 'tab-dashboard')) {
          return;
        }

        clockTime += 0.016;

        // 1. Smooth Planetary Rotation (Lively speed ~0.0016)
        if (!isDragging) {
          globeGroup.rotation.y += 0.0016;
          if (Math.abs(this.velX) > 0.0001) {
            globeGroup.rotation.y += this.velX;
            this.velX *= 0.94;
          }
          if (Math.abs(this.velY) > 0.0001) {
            globeGroup.rotation.x += this.velY;
            this.velY *= 0.94;
            globeGroup.rotation.x = Math.max(-0.75, Math.min(0.75, globeGroup.rotation.x));
          }
        }

        // 2. Zero-Gravity Floating Breathing Motion
        globeGroup.position.y = Math.sin(clockTime * 0.8) * 2.2;

        // 3. Update Atmosphere Uniform Pulse
        atmosUniforms.uTime.value = clockTime;

        // 4. Rotating Telemetry Orbit Rings & Satellites
        orbitGroup1.rotation.z += 0.0018;
        orbitGroup2.rotation.z -= 0.0014;

        satAngle1 += 0.012;
        satAngle2 += 0.012;
        satAngle3 -= 0.009;

        const rOrbit1 = globeRadius * 1.32;
        satMesh1.position.set(rOrbit1 * Math.cos(satAngle1), rOrbit1 * Math.sin(satAngle1), 0);
        satMesh2.position.set(rOrbit1 * Math.cos(satAngle2), rOrbit1 * Math.sin(satAngle2), 0);

        const rOrbit2 = globeRadius * 1.48;
        satMesh3.position.set(rOrbit2 * Math.cos(satAngle3), rOrbit2 * Math.sin(satAngle3), 0);

        // 5. Animate Hub Radar Ripple Waves (Expanding concentric rings)
        for (let rip of hubRipples) {
          rip.progress1 += rip.speed;
          if (rip.progress1 > 1.0) rip.progress1 = 0.0;
          const s1 = 1.0 + rip.progress1 * 2.5;
          rip.mesh1.scale.set(s1, s1, 1);
          rip.mat1.opacity = Math.max(0, (1.0 - rip.progress1) * 0.85);

          rip.progress2 += rip.speed;
          if (rip.progress2 > 1.0) rip.progress2 = 0.0;
          const s2 = 1.0 + rip.progress2 * 2.5;
          rip.mesh2.scale.set(s2, s2, 1);
          rip.mat2.opacity = Math.max(0, (1.0 - rip.progress2) * 0.65);
        }

        // 6. Animate Streaming Laser Comets along Freight Corridors
        for (let p of this.particlesAlongArcs) {
          p.progress += p.speed;
          if (p.progress > 1.0) p.progress = 0.0;

          for (let node of p.comet) {
            let nodeProg = p.progress - node.offset;
            if (nodeProg < 0) nodeProg += 1.0;
            const pos = p.curve.getPoint(nodeProg);
            node.mesh.position.copy(pos);
            const arcPulse = (0.8 + Math.sin(nodeProg * Math.PI) * 0.6) * node.scale;
            node.mesh.scale.set(arcPulse, arcPulse, arcPulse);
          }
        }

        renderer.render(scene, camera);
      };
      animate();
    },

    bindEvents() {
      window.addEventListener('resize', () => {
        const container = document.getElementById('globe-3d-canvas-container');
      this.isGlobeVisible = true;

      // High-performance Visibility Observer (Pauses WebGL when scrolled out of view or tabbed away)
      if ('IntersectionObserver' in window && container) {
        const obs = new IntersectionObserver((entries) => {
          for (let entry of entries) {
            this.isGlobeVisible = entry.isIntersecting && (!window.App || window.App.currentTab === 'tab-dashboard');
          }
        }, { threshold: 0.05 });
        obs.observe(container);
      }
        if (!container || !this.renderer || !this.camera) return;
        const width = container.clientWidth;
        const height = container.clientHeight;
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
      });
    }
  };

  window.LuxuryUI = LuxuryUI;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => LuxuryUI.init());
  } else {
    LuxuryUI.init();
  }

})(window);
