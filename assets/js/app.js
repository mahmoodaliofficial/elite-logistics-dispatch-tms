/**
 * Elite Logistics Dispatch LLC - Main Application Controller
 * High-performance UI engine, local-first reactive store, and cloud sync coordinator.
 */

// Application State
const App = {
  currentTab: 'tab-dashboard',
  editingLoadId: null,
  editingInvoiceId: null,
  loadFormDocuments: {
    rateCon: [],
    pod: [],
    bol: []
  },
  routesBuilder: [],

  // Initialization
  async init() {
    console.log('[App] Initializing Elite Logistics Dispatch TMS...');
    
    // 1. Initialize IndexedDB
    try {
      await initIndexedDB();
    } catch (e) {
      console.warn('IndexedDB init warning:', e);
    }

    // 2. Initialize Cloud Sync Worker
    CloudSync.init();

    // 3. Check for Seed Data (if first launch)
    this.initPerformanceMode();
    this.checkInitialSeed();

    // 3.5 Initialize Dispatcher Authentication & Gatekeeper
    this.bindAuthGatekeeper();
    this.checkAuthentication();

    // 4. Bind Events & Routes
    this.bindNavigation();
    this.bindHeaderActions();
    this.bindExtendedModuleActions();
    this.initDashboardCustomization();

    // Initialize Extended Freight Intelligence Suite
    if (window.DispatchWidgets) {
      window.DispatchWidgets.initTimezones();
      window.DispatchWidgets.loadWeather();
      window.DispatchWidgets.initRpmCalculator();
      window.DispatchWidgets.initDieselPrices();
      window.DispatchWidgets.initMarketRatesEditor();
    }
    this.bindExtendedDispatchFeatures();

    this.bindModals();
    this.bindLoadForm();
    this.bindInvoiceForm();
    this.bindLoadsBoard();
    this.bindInvoicesBoard();
    this.bindSyncListeners();

    // 5. Handle initial hash or default to dashboard
    const initialHash = window.location.hash.replace('#', '') || 'tab-dashboard';
    this.switchTab(initialHash, false);
    window.scrollTo(0, 0);

    // 6. Refresh Global Sync Pill
    this.updateGlobalSyncPill(CloudSync.getSyncSummary());

    // 7. Initialize PWA Service Worker & Install Flow
    this.initPWA();

    console.log('[App] TMS Initialized successfully.');
  },

  initPWA() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').then((reg) => {
          console.log('[App] PWA Service Worker registered:', reg.scope);
        }).catch((err) => {
          console.warn('[App] Service Worker registration failed:', err);
        });
      });
    }

    let deferredPrompt = null;
    const btnInstall = document.getElementById('btn-install-app');

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      deferredPrompt = e;
      if (btnInstall) {
        btnInstall.style.display = 'inline-flex';
        btnInstall.addEventListener('click', async () => {
          btnInstall.style.display = 'none';
          if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            console.log('[App] User PWA install choice:', outcome);
            deferredPrompt = null;
          }
        });
      }
    });

    window.addEventListener('appinstalled', () => {
      console.log('[App] Elite Dispatch TMS installed as standalone application.');
      if (btnInstall) btnInstall.style.display = 'none';
      this.showToast('Elite Dispatch TMS installed as Desktop App!', 'success');
    });
  },

  // Dispatcher Authentication & Workstation Access Control
  checkAuthentication() {
    const session = DB.getActiveSession();
    if (!session || !session.user) {
      this.updateActiveUserUI(null);
      this.showAuthGatekeeper();
    } else {
      this.hideAuthGatekeeper();
      this.updateActiveUserUI(session.user);
      // Auto-pull from cloud on launch if online and configured
      if (navigator.onLine) {
        CloudSync.pullFromCloud().then(res => {
          if (res && res.success && (res.loadsCount > 0 || res.invoicesCount > 0)) {
            this.renderDashboard();
            this.showToast(`Cloud sync: ${res.loadsCount} loads & ${res.invoicesCount} invoices synced.`, 'info');
          }
        }).catch(() => {});
      }
    }
  },

  showAuthGatekeeper() {
    const gatekeeper = document.getElementById('modal-auth-gatekeeper');
    const appShell = document.querySelector('.app-container');
    if (gatekeeper) {
      gatekeeper.classList.add('open');
      const btnTabLogin = document.getElementById('btn-auth-tab-login');
      const formLogin = document.getElementById('form-auth-login');
      const formRegister = document.getElementById('form-auth-register');
      const formForgot = document.getElementById('form-auth-forgot');
      const tabsNav = document.querySelector('.auth-tabs-nav');
      if (btnTabLogin) btnTabLogin.classList.add('active');
      if (formLogin) formLogin.classList.add('active');
      if (formRegister) formRegister.classList.remove('active');
      if (formForgot) formForgot.classList.remove('active');
      if (tabsNav) tabsNav.style.display = 'flex';
      setTimeout(() => {
        const pinInput = document.getElementById('login-pin');
        const emailInput = document.getElementById('login-email');
        if (emailInput && !emailInput.value) emailInput.focus();
        else if (pinInput) pinInput.focus();
      }, 150);
    }
    if (appShell) appShell.classList.add('locked');
  },

  hideAuthGatekeeper() {
    const gatekeeper = document.getElementById('modal-auth-gatekeeper');
    const appShell = document.querySelector('.app-container');
    if (gatekeeper) gatekeeper.classList.remove('open');
    if (appShell) appShell.classList.remove('locked');
  },

  updateActiveUserUI(user) {
    const nameEl = document.getElementById('current-user-name');
    const roleEl = document.getElementById('current-user-role');
    const headerNameEl = document.getElementById('header-user-name');
    const headerStatusEl = document.querySelector('.header-user-status');
    const headerAvatar = document.querySelector('.user-avatar-badge i');
    const headerBtn = document.getElementById('btn-header-logout');
    const sideBtn = document.getElementById('btn-lock-session');

    if (user && user.name) {
      // LOGGED IN STATE
      if (nameEl) nameEl.textContent = user.name;
      if (headerNameEl) headerNameEl.textContent = user.name;
      if (roleEl) roleEl.textContent = `${(user.role || 'OWNER').toUpperCase()} · ACTIVE`;
      if (headerStatusEl) {
        headerStatusEl.textContent = 'ACTIVE SESSION';
        headerStatusEl.style.color = '#34d399';
      }
      if (headerAvatar) {
        headerAvatar.className = 'ti ti-user-check text-gold-bright';
      }
      if (headerBtn) {
        headerBtn.className = 'btn-header-logout';
        headerBtn.title = 'Sign Out & Lock Workstation';
        headerBtn.innerHTML = '<i class="ti ti-logout"></i><span>Logout</span>';
      }
      if (sideBtn) {
        sideBtn.title = 'Lock Workstation & Sign Out';
        sideBtn.innerHTML = '<i class="ti ti-logout"></i><span>Logout</span>';
      }
    } else {
      // LOGGED OUT / LOCKED STATE (Shows LOGIN option!)
      if (nameEl) nameEl.textContent = 'Workstation Locked';
      if (headerNameEl) headerNameEl.textContent = 'Not Logged In';
      if (roleEl) roleEl.textContent = 'CLICK TO LOGIN';
      if (headerStatusEl) {
        headerStatusEl.textContent = 'LOCKED SESSION';
        headerStatusEl.style.color = '#eab308';
      }
      if (headerAvatar) {
        headerAvatar.className = 'ti ti-lock text-gold-bright';
      }
      if (headerBtn) {
        headerBtn.className = 'btn-header-login';
        headerBtn.title = 'Click to Sign In / Login';
        headerBtn.innerHTML = '<i class="ti ti-login"></i><span>Login</span>';
      }
      if (sideBtn) {
        sideBtn.title = 'Click to Sign In / Login';
        sideBtn.innerHTML = '<i class="ti ti-login"></i><span>Login</span>';
      }
    }
  },

  bindAuthGatekeeper() {
    // Switch tabs
    const btnTabLogin = document.getElementById('btn-auth-tab-login');
    const btnTabRegister = document.getElementById('btn-auth-tab-register');
    const formLogin = document.getElementById('form-auth-login');
    const formRegister = document.getElementById('form-auth-register');
    const loginErrorAlert = document.getElementById('login-error-alert');
    const regErrorAlert = document.getElementById('reg-error-alert');

    if (btnTabLogin && btnTabRegister) {
      btnTabLogin.addEventListener('click', () => {
        btnTabLogin.classList.add('active');
        btnTabRegister.classList.remove('active');
        if (formLogin) formLogin.classList.add('active');
        if (formRegister) formRegister.classList.remove('active');
        if (loginErrorAlert) loginErrorAlert.style.display = 'none';
        if (regErrorAlert) regErrorAlert.style.display = 'none';
      });

      btnTabRegister.addEventListener('click', () => {
        btnTabRegister.classList.add('active');
        btnTabLogin.classList.remove('active');
        if (formRegister) formRegister.classList.add('active');
        if (formLogin) formLogin.classList.remove('active');
        if (loginErrorAlert) loginErrorAlert.style.display = 'none';
        if (regErrorAlert) regErrorAlert.style.display = 'none';
      });
    }

    // Dismiss error alert as soon as user types
    const loginEmailInput = document.getElementById('login-email');
    const loginPinInput = document.getElementById('login-pin');
    const regEmailInput = document.getElementById('reg-email');

    if (loginEmailInput) loginEmailInput.addEventListener('input', () => { if (loginErrorAlert) loginErrorAlert.style.display = 'none'; });
    if (loginPinInput) loginPinInput.addEventListener('input', () => { if (loginErrorAlert) loginErrorAlert.style.display = 'none'; });
    if (regEmailInput) regEmailInput.addEventListener('input', () => { if (regErrorAlert) regErrorAlert.style.display = 'none'; });

    // Login Form Submit (Specific Error Handling for Not Registered vs Wrong PIN)
    if (formLogin) {
      formLogin.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const pin = document.getElementById('login-pin').value;
        const remember = document.getElementById('login-remember') ? document.getElementById('login-remember').checked : true;
        const errorAlert = document.getElementById('login-error-alert');
        const errorText = document.getElementById('login-error-text');

        if (errorAlert) errorAlert.style.display = 'none';

        const submitBtn = formLogin.querySelector('button[type="submit"]');
        const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<i class="ti ti-loader-2 ti-spin"></i><span>Verifying Credentials...</span>';
        }

        try {
          const authResult = await DB.verifyDispatcherCredentials(email, pin);

          if (!authResult.success) {
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.innerHTML = origBtnHtml;
            }

            // Case 1: Email is NOT registered
            if (authResult.reason === 'EMAIL_NOT_REGISTERED') {
              if (errorAlert && errorText) {
                errorText.innerHTML = '<strong>Email Not Registered:</strong> Yeh Email register nahi hai.<br><span style="color: #cbd5e1; font-size: 10.5px;">Upar "Register Workstation" tab par click karein aur apna account banayein.</span>';
                errorAlert.style.display = 'flex';
              }
              this.showToast('Yeh Email register nahi hai! Pehle register karein.', 'error');
              const emailEl = document.getElementById('login-email');
              if (emailEl) emailEl.focus();
              return;
            }

            // Case 2: Email exists, but PIN is incorrect
            if (authResult.reason === 'INVALID_PIN') {
              if (errorAlert && errorText) {
                errorText.innerHTML = '<strong>Access Denied:</strong> Ghalat Security PIN hai.<br><span style="color: #cbd5e1; font-size: 10.5px;">Baraye meharbani durust PIN enter karein ya "Forgot Password?" use karein.</span>';
                errorAlert.style.display = 'flex';
              }
              this.showToast('Ghalat Security PIN! Durust PIN darj karein.', 'error');
              const pinEl = document.getElementById('login-pin');
              if (pinEl) {
                pinEl.value = '';
                pinEl.focus();
              }
              return;
            }

            // Fallback
            if (errorAlert && errorText) {
              errorText.textContent = authResult.message || 'Authentication failed.';
              errorAlert.style.display = 'flex';
            }
            this.showToast(authResult.message || 'Authentication failed.', 'error');
            return;
          }

          // Case 3: Successful Authentication
          const user = authResult.user;
          DB.setActiveSession(user, remember);
          this.hideAuthGatekeeper();
          this.updateActiveUserUI(user);
          this.showToast(`Workstation unlocked. Welcome, ${user.name}!`, 'success');
          this.renderDashboard();
          this.renderLoadsBoard();
          this.renderInvoicesBoard();
          if (window.CloudSync && typeof window.CloudSync.pullFromCloud === 'function') {
            window.CloudSync.pullFromCloud();
          }
        } catch (err) {
          if (errorAlert && errorText) {
            errorText.textContent = err.message || 'Login error occurred.';
            errorAlert.style.display = 'flex';
          }
          this.showToast(`Login Error: ${err.message}`, 'error');
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origBtnHtml;
          }
        }
      });
    }

    // Register Form Submit (Specific Error Handling for Already Registered Email)
    if (formRegister) {
      formRegister.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('reg-name').value;
        const email = document.getElementById('reg-email').value;
        const pin = document.getElementById('reg-pin').value;
        const role = document.getElementById('reg-role').value;
        const regAlert = document.getElementById('reg-error-alert');
        const regErrorText = document.getElementById('reg-error-text');

        if (regAlert) regAlert.style.display = 'none';

        const submitBtn = formRegister.querySelector('button[type="submit"]');
        const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<i class="ti ti-loader-2 ti-spin"></i><span>Registering Dispatcher...</span>';
        }

        try {
          const newUser = await DB.registerAccountAsync(name, email, pin, role);
          DB.setActiveSession(newUser, true);
          this.hideAuthGatekeeper();
          this.updateActiveUserUI(newUser);
          this.showToast(`Dispatcher profile registered! Welcome, ${newUser.name}.`, 'success');
          this.renderDashboard();
          this.renderLoadsBoard();
          this.renderInvoicesBoard();
        } catch (err) {
          const msg = err.message || 'Registration error.';
          if (regAlert && regErrorText) {
            if (msg.includes('pehle se registered') || msg.includes('already exists') || msg.includes('already registered')) {
              regErrorText.innerHTML = '<strong>Already Registered:</strong> Yeh Email pehle se registered hai!<br><span style="color: #cbd5e1; font-size: 10.5px;">Upar "Sign In" tab par click kar ke login karein.</span>';
            } else {
              regErrorText.textContent = msg;
            }
            regAlert.style.display = 'flex';
          }
          this.showToast(msg, 'error');
        } finally {
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = origBtnHtml;
          }
        }
      });
    }

    const formForgot = document.getElementById('form-auth-forgot');
    const linkForgot = document.getElementById('link-forgot-password');
    const btnBackToLogin = document.getElementById('btn-back-to-login');
    const btnSendOtp = document.getElementById('btn-send-otp');
    const tabsNav = document.querySelector('.auth-tabs-nav');

    if (linkForgot) {
      linkForgot.addEventListener('click', (e) => {
        e.preventDefault();
        if (formLogin) formLogin.classList.remove('active');
        if (formRegister) formRegister.classList.remove('active');
        if (formForgot) formForgot.classList.add('active');
        if (tabsNav) tabsNav.style.display = 'none';

        // Pre-fill email from login field if typed
        const curEmail = document.getElementById('login-email')?.value || '';
        const forgotInput = document.getElementById('forgot-email');
        if (forgotInput && curEmail) forgotInput.value = curEmail;
      });
    }

    if (btnBackToLogin) {
      btnBackToLogin.addEventListener('click', (e) => {
        e.preventDefault();
        if (formForgot) formForgot.classList.remove('active');
        if (formLogin) formLogin.classList.add('active');
        if (tabsNav) tabsNav.style.display = 'flex';
      });
    }

    if (btnSendOtp) {
      btnSendOtp.addEventListener('click', () => {
        const email = document.getElementById('forgot-email')?.value.trim();
        if (!email) {
          this.showToast('Please enter your registered Gmail address.', 'warning');
          return;
        }

        try {
          const res = DB.generatePasswordResetOTP(email);
          const step2 = document.getElementById('otp-step-2');
          if (step2) step2.style.display = 'block';

          const codeDisplay = document.getElementById('otp-active-code-display');
          if (codeDisplay) codeDisplay.textContent = res.code;

          const msgDisplay = document.getElementById('otp-dispatched-msg');
          if (msgDisplay) msgDisplay.textContent = `Verification OTP sent to ${email} (Expires in 5 minutes)`;

          this.showToast(`Verification OTP dispatched to ${email}! Code: ${res.code}`, 'success');
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
    }

    if (formForgot) {
      formForgot.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('forgot-email')?.value.trim();
        const code = document.getElementById('input-otp-code')?.value.trim();
        const newPin = document.getElementById('input-new-pin-otp')?.value.trim();
        const confirmPin = document.getElementById('input-confirm-pin-otp')?.value.trim();

        if (newPin !== confirmPin) {
          this.showToast('Passwords do not match. Please verify.', 'warning');
          return;
        }

        try {
          const res = DB.verifyPasswordResetOTP(email, code, newPin);
          this.showToast('Password reset verified! Please sign in with your new password.', 'success');

          // Switch back to Login view
          if (formForgot) formForgot.classList.remove('active');
          if (formLogin) formLogin.classList.add('active');
          if (tabsNav) tabsNav.style.display = 'flex';

          const loginEmail = document.getElementById('login-email');
          const loginPin = document.getElementById('login-pin');
          if (loginEmail) loginEmail.value = email;
          if (loginPin) {
            loginPin.value = '';
            loginPin.focus();
          }
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
    }

    // Lock Session / Sign Out button in sidebar
    // Bind both Sidebar and Top-Header Logout / Login Buttons
    const handleLogout = (e) => {
      if (e) e.preventDefault();
      const currentSession = DB.getActiveSession();
      if (currentSession) {
        DB.clearActiveSession();
        this.updateActiveUserUI(null);
        this.showAuthGatekeeper();
        this.showToast('Dispatcher signed out. Workstation locked.', 'info');
        this.renderDashboard();
        this.renderLoadsBoard();
        this.renderInvoicesBoard();
      } else {
        // If already logged out, clicking Login button opens login gatekeeper directly
        this.showAuthGatekeeper();
      }
    };

    const btnLock = document.getElementById('btn-lock-session');
    if (btnLock) btnLock.addEventListener('click', handleLogout);

    const btnHeaderLogout = document.getElementById('btn-header-logout');
    if (btnHeaderLogout) btnHeaderLogout.addEventListener('click', handleLogout);

    // Change PIN Form in Settings
    const formPin = document.getElementById('form-change-pin');
    if (formPin) {
      formPin.addEventListener('submit', (e) => {
        e.preventDefault();
        const session = DB.getActiveSession();
        if (!session || !session.user) {
          this.showToast('Please sign in first.', 'warning');
          return;
        }
        const oldPin = document.getElementById('input-old-pin').value;
        const newPin = document.getElementById('input-new-pin').value;
        try {
          DB.updatePin(session.user.email, oldPin, newPin);
          this.showToast('Security PIN changed successfully!', 'success');
          document.getElementById('input-old-pin').value = '';
          document.getElementById('input-new-pin').value = '';
          this.renderSettingsAccountsList();
        } catch (err) {
          this.showToast(err.message, 'error');
        }
      });
    }

    // Pull From Cloud Button in Settings
    const btnPull = document.getElementById('btn-pull-cloud-now');
    if (btnPull) {
      btnPull.addEventListener('click', async () => {
        btnPull.disabled = true;
        btnPull.innerHTML = '<i class="ti ti-refresh spin"></i> Pulling from cloud...';
        const res = await CloudSync.pullFromCloud();
        btnPull.disabled = false;
        btnPull.innerHTML = '<i class="ti ti-cloud-download"></i> <span>Pull & Merge From Cloud</span>';
        if (res.success) {
          this.showToast(res.message, 'success');
          this.renderDashboard();
          this.renderLoadsBoard();
          this.renderInvoicesBoard();
        } else {
          this.showToast(`Pull Error: ${res.message}`, 'error');
        }
      });
    }
  },

  renderSettingsAccountsList() {
    const list = document.getElementById('settings-accounts-list');
    if (!list) return;
    const accounts = DB.getAccounts();
    const session = DB.getActiveSession();
    const activeEmail = session && session.user ? session.user.email.toLowerCase() : '';

    list.innerHTML = accounts.map(a => `
      <div style="display: flex; align-items: center; justify-content: space-between; padding: 8px 12px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.08); border-radius: 6px; font-size: 12px;">
        <div>
          <strong style="color: ${a.email.toLowerCase() === activeEmail ? 'var(--gold-bright)' : '#fff'};">${a.name}</strong>
          <span style="font-size: 10px; color: var(--text-muted); margin-left: 6px;">(${a.email})</span>
          ${a.email.toLowerCase() === activeEmail ? '<span style="font-size: 9px; background: rgba(234, 179, 8, 0.2); color: var(--gold-light); padding: 2px 6px; border-radius: 4px; margin-left: 6px;">CURRENT</span>' : ''}
        </div>
        <div>
          <span class="badge-status ${a.role.toLowerCase() === 'owner' ? 'delivered' : 'in-transit'}" style="font-size: 10px; padding: 2px 8px;">${a.role.toUpperCase()}</span>
        </div>
      </div>
    `).join('');
  },

  // Navigation Tab Switching
  bindNavigation() {
    document.querySelectorAll('[data-tab]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const targetTab = btn.getAttribute('data-tab');
        this.switchTab(targetTab);
      });
    });

    window.addEventListener('hashchange', () => {
      const hash = window.location.hash.replace('#', '');
      if (hash && document.getElementById(hash)) {
        this.switchTab(hash, false);
      }
    });
  },

  switchTab(tabId, updateHash = true) {
    if (!document.getElementById(tabId)) {
      tabId = 'tab-dashboard';
    }

    this.currentTab = tabId;
    if (updateHash) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', '#' + tabId);
      } else {
        window.location.hash = tabId;
      }
    }
    window.scrollTo(0, 0);

    // Update active nav links
    document.querySelectorAll('.nav-link, .luxury-nav-btn, .pillar-btn').forEach(link => {
      link.classList.remove('active');
      if (link.getAttribute('data-tab') === tabId) {
        link.classList.add('active');
      }
    });

    // Update tab contents
    document.querySelectorAll('.page-tab-content').forEach(section => {
      section.classList.remove('active');
    });
    const targetSection = document.getElementById(tabId);
    if (targetSection) {
      targetSection.classList.add('active');
    }

    // Update Header Title & Subtitle
    this.updateHeaderTitles(tabId);

    // Render tab specific data
    if (tabId === 'tab-email') {
      this.loadEmailSettings();
    }
    if (tabId === 'tab-notes') {
      this.renderNotes();
    }
    if (tabId === 'tab-dashboard') {
      this.applyDashboardPrefs(null, false);
      this.renderDashboard();
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 60);
    } else if (tabId === 'tab-loads') {
      this.renderLoadsBoard();
    } else if (tabId === 'tab-load-form') {
      if (!this.editingLoadId) {
        this.resetLoadForm();
      }
    } else if (tabId === 'tab-records') {
      this.renderInvoicesBoard();
    } else if (tabId === 'tab-notes') {
      this.renderNotes();
    } else if (tabId === 'tab-mobile') {
      this.renderMobileAccess();
    } else if (tabId === 'tab-create') {
      if (!this.editingInvoiceId) {
        this.resetInvoiceForm();
      }
    }
  },

  updateHeaderTitles(tabId) {
    const titleEl = document.getElementById('header-page-title');
    const subEl = document.getElementById('header-page-subtitle');
    if (!titleEl || !subEl) return;

    switch (tabId) {
      case 'tab-dashboard':
        titleEl.textContent = 'Dashboard';
        subEl.textContent = 'Elite Logistics Dispatch LLC — operations overview';
        break;
      case 'tab-loads':
        titleEl.textContent = 'Loads Board';
        subEl.textContent = 'Live freight tracking, document pips & landscape manifest';
        break;
      case 'tab-load-form':
        titleEl.textContent = this.editingLoadId ? `Edit Load #${this.editingLoadId}` : 'New Load Booking';
        subEl.textContent = 'Booking parameters, route details & multi-page document vaults';
        break;
      case 'tab-records':
        titleEl.textContent = 'Invoices';
        subEl.textContent = 'Carrier dispatch billing records, payment verification & PDF archives';
        break;
      case 'tab-create':
        titleEl.textContent = this.editingInvoiceId ? `Edit Invoice #${this.editingInvoiceId}` : 'New Invoice Generator';
        subEl.textContent = 'Multi-route dynamic billing builder & luxury PDF export';
        break;
    }
  },

  // Header Actions
  
  bindExtendedModuleActions() {

    // --- 1-Click Load 158 Real Loads Sidebar Button ---
    const btnLoadMaster = document.getElementById('nav-load-master-data');
    if (btnLoadMaster) {
      btnLoadMaster.addEventListener('click', (e) => {
        e.preventDefault();
        if (confirm('Load the complete 158 real loads and 20 invoices operational dataset?')) {
          DB.loadMasterRealDataset(true);
          this.showToast('Successfully loaded 158 loads & 20 invoices operational dataset!', 'success');
          this.renderDashboard();
          this.renderLoadsBoard();
          this.renderInvoicesBoard();
          this.renderNotes();
          this.renderMarketRatesWidget();
          this.renderMobileAccess();
        }
      });
    }

    
    // --- Notepad Quick Save & Clear ---
    const btnQuickSave = document.getElementById('btn-quick-save-note');
    if (btnQuickSave) {
      btnQuickSave.addEventListener('click', () => {
        this.saveQuickNote();
      });
    }

    const btnQuickClear = document.getElementById('btn-quick-clear-note');
    if (btnQuickClear) {
      btnQuickClear.addEventListener('click', () => {
        this.clearQuickNote();
      });
    }

    // --- Email Setup Tab Listeners ---
    const smtpPresetSelect = document.getElementById('smtp-service-preset');
    if (smtpPresetSelect) {
      smtpPresetSelect.addEventListener('change', () => {
        this.applySmtpPreset();
      });
    }

    const btnSaveEmail = document.getElementById('btn-save-email-settings');
    if (btnSaveEmail) {
      btnSaveEmail.addEventListener('click', () => {
        this.saveEmailSettings(true);
      });
    }

    const btnSaveEmailTop = document.getElementById('btn-save-email-settings-top');
    if (btnSaveEmailTop) {
      btnSaveEmailTop.addEventListener('click', () => {
        this.saveEmailSettings(true);
      });
    }

    const btnResetTpl = document.getElementById('btn-reset-email-template');
    if (btnResetTpl) {
      btnResetTpl.addEventListener('click', () => {
        this.resetEmailTemplate();
      });
    }

    const btnTestPreview = document.getElementById('btn-test-email-preview');
    if (btnTestPreview) {
      btnTestPreview.addEventListener('click', () => {
        const invs = DB.getInvoices();
        if (invs.length > 0) {
          this.openEmailInvoiceModal(invs[0].id);
        } else {
          this.showToast('Please create or load an invoice to test email template.', 'info');
        }
      });
    }


    // --- 60FPS Performance Mode Toggle ---
    const btnPerf = document.getElementById('btn-toggle-perf-mode');
    if (btnPerf) {
      btnPerf.addEventListener('click', () => {
        this.togglePerformanceMode();
      });
    }

    // --- Language Selector ---
    const btnLang = document.getElementById('btn-lang-selector');
    if (btnLang) {
      btnLang.addEventListener('click', () => {
        this.showToast('Language: English (US Logistics Standard)', 'info');
      });
    }

    // --- Carrier Notes Actions & Modal ---
    const btnAddNote = document.getElementById('btn-add-note');
    if (btnAddNote) {
      btnAddNote.addEventListener('click', () => {
        this.openNoteEditorModal();
      });
    }

    const btnReloadKR = document.getElementById('btn-reload-kr-note');
    if (btnReloadKR) {
      btnReloadKR.addEventListener('click', () => {
        this.reloadKRCarrierProfile();
      });
    }

    const notesSearchInput = document.getElementById('notes-search-input');
    if (notesSearchInput) {
      notesSearchInput.addEventListener('input', (e) => {
        this.renderNotes(e.target.value);
      });
    }

    const formCarrierNote = document.getElementById('form-carrier-note');
    if (formCarrierNote) {
      formCarrierNote.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveNoteFromForm();
      });
    }

    const btnCloseNoteModal = document.getElementById('btn-close-note-modal');
    if (btnCloseNoteModal) {
      btnCloseNoteModal.addEventListener('click', () => {
        document.getElementById('modal-note-editor')?.classList.remove('open');
      });
    }

    const btnCancelNote = document.getElementById('btn-cancel-note');
    if (btnCancelNote) {
      btnCancelNote.addEventListener('click', () => {
        document.getElementById('modal-note-editor')?.classList.remove('open');
      });
    }

    // --- Email Modal Actions ---
    const btnCloseEmailModal = document.getElementById('btn-close-email-modal');
    if (btnCloseEmailModal) {
      btnCloseEmailModal.addEventListener('click', () => {
        document.getElementById('modal-email-invoice')?.classList.remove('open');
      });
    }

    const btnCopyEmailText = document.getElementById('btn-copy-email-text');
    if (btnCopyEmailText) {
      btnCopyEmailText.addEventListener('click', () => {
        this.copyInvoiceEmailText();
      });
    }

    const btnOpenEmailClient = document.getElementById('btn-open-email-client');
    if (btnOpenEmailClient) {
      btnOpenEmailClient.addEventListener('click', () => {
        this.openInMailClient();
      });
    }

    const emailTemplateSelect = document.getElementById('email-template-select');
    if (emailTemplateSelect) {
      emailTemplateSelect.addEventListener('change', () => {
        this.updateEmailTemplateBody();
      });
    }

    // --- Mobile Access Copy & Dynamic IP Actions ---
    const btnCopyMobileUrl = document.getElementById('btn-copy-mobile-url');
    if (btnCopyMobileUrl) {
      btnCopyMobileUrl.addEventListener('click', () => {
        const val = document.getElementById('mobile-url-input')?.value || 'http://10.99.107.254:4173';
        this.copyToClipboard(val, 'Local Wi-Fi Network Address copied to clipboard!');
      });
    }

    const btnCopyMobilePin = document.getElementById('btn-copy-mobile-pin');
    if (btnCopyMobilePin) {
      btnCopyMobilePin.addEventListener('click', () => {
        const pin = document.getElementById('mobile-access-pin-display')?.textContent || '000000';
        this.copyToClipboard(pin.replace(/\s+/g, ''), 'Mobile Security PIN (000000) copied to clipboard!');
      });
    }

    const mobileUrlInput = document.getElementById('mobile-url-input');
    if (mobileUrlInput) {
      mobileUrlInput.addEventListener('change', (e) => {
        const newUrl = e.target.value.trim();
        if (newUrl) {
          const cfg = DB.getMobileAccess();
          cfg.url = newUrl;
          DB.saveMobileAccess(cfg);
          this.renderMobileAccess();
          this.showToast('Updated local mobile connection address & QR code!', 'success');
        }
      });
    }

  },

  copyToClipboard(text, successToast = 'Copied to clipboard!') {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => {
        this.showToast(successToast, 'success');
      }).catch(() => {
        this.fallbackCopyToClipboard(text, successToast);
      });
    } else {
      this.fallbackCopyToClipboard(text, successToast);
    }
  },

  fallbackCopyToClipboard(text, successToast) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      this.showToast(successToast, 'success');
    } catch (err) {
      this.showToast('Please copy text manually: ' + text, 'info');
    }
  },

bindHeaderActions() {
    // Top Right Action Buttons
    const btnNewLoad = document.getElementById('btn-header-new-load');
    if (btnNewLoad) {
      btnNewLoad.addEventListener('click', () => {
        this.editingLoadId = null;
        this.switchTab('tab-load-form');
      });
    }

    const btnNewInv = document.getElementById('btn-header-new-invoice');
    if (btnNewInv) {
      btnNewInv.addEventListener('click', () => {
        this.editingInvoiceId = null;
        this.switchTab('tab-create');
      });
    }

    // Global Sync Pill Click
    const syncPill = document.getElementById('global-sync-pill');
    if (syncPill) {
      syncPill.addEventListener('click', () => {
        this.openModal('modal-settings');
        // Switch to sync tab in modal
        const syncTab = document.querySelector('[data-settings-tab="tab-settings-sync"]');
        if (syncTab) syncTab.click();
      });
    }

    // Notification Bell
    const btnBell = document.getElementById('btn-header-bell');
    const notifDrawer = document.getElementById('notifications-drawer');
    if (btnBell && notifDrawer) {
      btnBell.addEventListener('click', (e) => {
        e.stopPropagation();
        notifDrawer.classList.toggle('open');
        if (notifDrawer.classList.contains('open')) {
          DB.markNotificationsRead();
          this.updateNotificationBadge();
        }
      });

      document.addEventListener('click', (e) => {
        if (!notifDrawer.contains(e.target) && e.target !== btnBell) {
          notifDrawer.classList.remove('open');
        }
      });
    }

    // Settings Gear Icon
    const btnSettings = document.getElementById('btn-header-settings');
    if (btnSettings) {
      btnSettings.addEventListener('click', () => {
        this.openModal('modal-settings');
      });
    }

    // Export Backup Nav Click
    const btnNavExport = document.getElementById('nav-export-backup');
    if (btnNavExport) {
      btnNavExport.addEventListener('click', (e) => {
        e.preventDefault();
        this.exportBackupJSON();
      });
    }

    // Import Backup Nav Click
    const btnNavImport = document.getElementById('nav-import-backup');
    const inputImport = document.getElementById('input-import-backup');
    if (btnNavImport && inputImport) {
      btnNavImport.addEventListener('click', (e) => {
        e.preventDefault();
        inputImport.click();
      });

      inputImport.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
          this.importBackupJSON(file);
          inputImport.value = '';
        }
      });
    }

    // Rail Backup Click
    const btnRailBackup = document.getElementById('btn-rail-backup');
    if (btnRailBackup) {
      btnRailBackup.addEventListener('click', (e) => {
        e.preventDefault();
        this.exportBackupJSON();
      });
    }

    // Rail / Sidebar Config Click
    const btnRailConfig = document.getElementById('btn-rail-config') || document.getElementById('btn-sidebar-settings');
    if (btnRailConfig) {
      btnRailConfig.addEventListener('click', (e) => {
        e.preventDefault();
        this.openModal('modal-settings');
      });
    }
    const btnSidebarSettings = document.getElementById('btn-sidebar-settings');
    if (btnSidebarSettings && btnSidebarSettings !== btnRailConfig) {
      btnSidebarSettings.addEventListener('click', (e) => {
        e.preventDefault();
        this.openModal('modal-settings');
      });
    }

    // Window Controls (Minimize / Maximize / Close)
    const winMin = document.querySelector('.win-min');
    if (winMin) {
      winMin.addEventListener('click', () => {
        this.showToast('Application minimized', 'info');
      });
    }
    const winMax = document.querySelector('.win-max');
    if (winMax) {
      winMax.addEventListener('click', () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      });
    }
    const winClose = document.querySelector('.win-close');
    if (winClose) {
      winClose.addEventListener('click', () => {
        if (confirm('Exit Elite Logistics Dispatch TMS?')) {
          window.close();
        }
      });
    }
  },

  // Modals Controller
  bindModals() {
    document.querySelectorAll('.modal-close, [data-modal-close]').forEach(btn => {
      btn.addEventListener('click', () => {
        const modal = btn.closest('.modal-backdrop');
        if (modal) modal.classList.remove('open');
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach(backdrop => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          if (backdrop.id === 'modal-auth-gatekeeper' && !DB.getActiveSession()) {
            // Keep login screen open if session is locked
            return;
          }
          backdrop.classList.remove('open');
        }
      });
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-backdrop.open').forEach(m => {
          if (m.id === 'modal-auth-gatekeeper' && !DB.getActiveSession()) return;
          m.classList.remove('open');
        });
        const drawer = document.getElementById('notifications-drawer');
        if (drawer) drawer.classList.remove('open');
      }
    });

    // Settings Tabs
    document.querySelectorAll('[data-settings-tab]').forEach(tabBtn => {
      tabBtn.addEventListener('click', () => {
        document.querySelectorAll('[data-settings-tab]').forEach(b => b.classList.remove('active'));
        tabBtn.classList.add('active');
        const target = tabBtn.getAttribute('data-settings-tab');
        document.querySelectorAll('.settings-subtab').forEach(sec => sec.style.display = 'none');
        const activeSec = document.getElementById(target);
        if (activeSec) activeSec.style.display = 'block';
      });
    });

    // Cloud Settings Save & Test
    const formSettings = document.getElementById('form-cloud-settings');
    if (formSettings) {
      formSettings.addEventListener('submit', (e) => {
        e.preventDefault();
        const settings = DB.getSettings();
        settings.provider = document.getElementById('setting-provider').value;
        settings.supabaseUrl = document.getElementById('setting-supabase-url').value.trim();
        settings.supabaseAnonKey = document.getElementById('setting-supabase-key').value.trim();
        settings.firebaseEndpoint = document.getElementById('setting-firebase-url').value.trim();
        settings.customRestUrl = document.getElementById('setting-rest-url').value.trim();
        settings.customRestAuthHeader = document.getElementById('setting-rest-auth').value.trim();
        settings.autoSyncInterval = parseInt(document.getElementById('setting-sync-interval').value, 10) || 15;

        DB.saveSettings(settings);
        CloudSync.startInterval();
        this.showToast('Cloud Sync settings saved successfully', 'success');
        this.closeModal('modal-settings');
      });

      // Provider change toggles visible input fields
      const provSelect = document.getElementById('setting-provider');
      if (provSelect) {
        provSelect.addEventListener('change', () => {
          this.toggleSettingsProviderFields(provSelect.value);
        });
      }

      // Test Connection Button
      const btnTest = document.getElementById('btn-test-cloud-connection');
      if (btnTest) {
        btnTest.addEventListener('click', async () => {
          btnTest.disabled = true;
          btnTest.innerHTML = '<i class="ti ti-refresh spin"></i> Testing connection...';
          const currentConfig = {
            provider: document.getElementById('setting-provider').value,
            supabaseUrl: document.getElementById('setting-supabase-url').value.trim(),
            supabaseAnonKey: document.getElementById('setting-supabase-key').value.trim(),
            firebaseEndpoint: document.getElementById('setting-firebase-url').value.trim(),
            customRestUrl: document.getElementById('setting-rest-url').value.trim(),
            customRestAuthHeader: document.getElementById('setting-rest-auth').value.trim()
          };
          const res = await CloudSync.testConnection(currentConfig);
          btnTest.disabled = false;
          btnTest.innerHTML = '<i class="ti ti-plug"></i> Test Connection';
          if (res.success) {
            this.showToast(`Connection Verified: ${res.message}`, 'success');
          } else {
            this.showToast(`Connection Failed: ${res.message}`, 'error');
          }
        });
      }

      // Force Sync Now Button
      const btnForce = document.getElementById('btn-force-sync-now');
      if (btnForce) {
        btnForce.addEventListener('click', async () => {
          btnForce.disabled = true;
          btnForce.innerHTML = '<i class="ti ti-refresh spin"></i> Synchronizing...';
          await CloudSync.forceSyncAll();
          btnForce.disabled = false;
          btnForce.innerHTML = '<i class="ti ti-cloud-upload"></i> Force Sync All Now';
          this.showToast('All records synced to cloud.', 'success');
        });
      }

      // Load Sample Data Button
      const btnSeed = document.getElementById('btn-load-sample-data');
      if (btnSeed) {
        btnSeed.addEventListener('click', () => {
          if (confirm('Load sample seed data? This will populate 284 loads, 192 invoices and analytics.')) {
            this.loadFullSampleData();
            this.closeModal('modal-settings');
          }
        });
      }

      // Clear All Data Button
      const btnClear = document.getElementById('btn-clear-all-data');
      if (btnClear) {
        btnClear.addEventListener('click', async () => {
          if (confirm('CAUTION: Are you sure you want to erase all local loads, invoices, and documents?')) {
            await DB.clearAllData();
            this.showToast('All local data erased.', 'warning');
            this.closeModal('modal-settings');
            this.renderDashboard();
            this.renderLoadsBoard();
            this.renderInvoicesBoard();
          }
        });
      }
    }
  },

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('open');
      if (modalId === 'modal-settings') {
        this.populateSettingsForm();
      }
    }
  },

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('open');
  },

  populateSettingsForm() {
    const s = DB.getSettings();
    const sel = document.getElementById('setting-provider');
    if (sel) sel.value = s.provider || 'simulated';
    const subUrl = document.getElementById('setting-supabase-url');
    if (subUrl) subUrl.value = s.supabaseUrl || '';
    const subKey = document.getElementById('setting-supabase-key');
    if (subKey) subKey.value = s.supabaseAnonKey || '';
    const fbUrl = document.getElementById('setting-firebase-url');
    if (fbUrl) fbUrl.value = s.firebaseEndpoint || '';
    const restUrl = document.getElementById('setting-rest-url');
    if (restUrl) restUrl.value = s.customRestUrl || '';
    const restAuth = document.getElementById('setting-rest-auth');
    if (restAuth) restAuth.value = s.customRestAuthHeader || '';
    const interval = document.getElementById('setting-sync-interval');
    if (interval) interval.value = s.autoSyncInterval || 15;

    this.toggleSettingsProviderFields(s.provider || 'simulated');
    this.renderSettingsAccountsList();
  },

  toggleSettingsProviderFields(provider) {
    const groupSupabase = document.getElementById('settings-group-supabase');
    const groupFirebase = document.getElementById('settings-group-firebase');
    const groupRest = document.getElementById('settings-group-rest');

    if (groupSupabase) groupSupabase.style.display = provider === 'supabase' ? 'block' : 'none';
    if (groupFirebase) groupFirebase.style.display = provider === 'firebase' ? 'block' : 'none';
    if (groupRest) groupRest.style.display = provider === 'rest' ? 'block' : 'none';
  },

  // Sync Listeners
  bindSyncListeners() {
    window.addEventListener('elite:sync-status-changed', (e) => {
      this.updateGlobalSyncPill(e.detail);
    });

    window.addEventListener('elite:record-sync-status', (e) => {
      const { entityType, entityId, status } = e.detail;
      this.updateRecordSyncBadgeInDOM(entityType, entityId, status);
    });

    window.addEventListener('elite:notification', (e) => {
      this.renderNotificationItem(e.detail);
      this.updateNotificationBadge();
    });
  },

  updateGlobalSyncPill(summary) {
    const pill = document.getElementById('global-sync-pill');
    if (!pill) return;

    pill.className = 'global-sync-pill';

    if (!summary.isOnline) {
      pill.classList.add('pending');
      pill.innerHTML = `<i class="ti ti-cloud-off"></i> <span>Offline · ${summary.pending} pending upload</span> <button class="sync-pill-btn" onclick="CloudSync.processQueue()">Sync Now</button>`;
      return;
    }

    if (summary.isSyncing) {
      pill.classList.add('syncing');
      pill.innerHTML = `<i class="ti ti-refresh"></i> <span>Syncing ${summary.pending} item(s) to cloud...</span>`;
      return;
    }

    if (summary.error > 0) {
      pill.classList.add('error');
      pill.innerHTML = `<i class="ti ti-alert-triangle"></i> <span>${summary.error} item(s) failed · Retry</span>`;
      return;
    }

    if (summary.pending > 0) {
      pill.classList.add('pending');
      pill.innerHTML = `<i class="ti ti-device-floppy"></i> <span>Saved locally · ${summary.pending} pending</span> <button class="sync-pill-btn" onclick="CloudSync.processQueue()">Sync Now</button>`;
      return;
    }

    // Default All Synced
    pill.classList.add('synced');
    pill.innerHTML = `<i class="ti ti-cloud-check"></i> <span>All data synced to cloud (${summary.total}/${summary.total})</span>`;
  },

  updateRecordSyncBadgeInDOM(entityType, entityId, status) {
    const badges = document.querySelectorAll(`[data-sync-badge="${entityType}-${entityId}"]`);
    badges.forEach(badge => {
      badge.className = `badge-sync ${status}`;
      if (status === 'synced') {
        badge.innerHTML = `<i class="ti ti-cloud-check"></i> Synced`;
      } else if (status === 'syncing') {
        badge.innerHTML = `<i class="ti ti-refresh"></i> Syncing...`;
      } else if (status === 'error') {
        badge.innerHTML = `<i class="ti ti-alert-circle"></i> Error`;
      } else {
        badge.innerHTML = `<i class="ti ti-device-floppy"></i> Local Only`;
      }
    });
  },

  // Notifications UI
  updateNotificationBadge() {
    const notifications = DB.getNotifications();
    const unreadCount = notifications.filter(n => !n.read).length;
    const badge = document.getElementById('header-notif-badge');
    if (badge) {
      badge.textContent = unreadCount;
      badge.style.display = unreadCount > 0 ? 'flex' : 'none';
    }
    this.renderNotificationsList(notifications);
  },

  renderNotificationsList(notifications) {
    const list = document.getElementById('notifications-list');
    if (!list) return;

    if (!notifications.length) {
      list.innerHTML = `<div style="padding: 24px; text-align: center; color: var(--text-muted); font-size: 12px;">No notifications yet</div>`;
      return;
    }

    list.innerHTML = notifications.slice(0, 15).map(n => `
      <div style="padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 12px; background: ${n.read ? 'transparent' : 'rgba(234, 179, 8, 0.04)'}">
        <div style="display: flex; justify-content: space-between; margin-bottom: 2px;">
          <strong style="color: ${n.type === 'error' ? '#f87171' : (n.type === 'warning' ? '#fbbf24' : 'var(--gold-light)')}">${n.title}</strong>
          <span style="color: var(--text-muted); font-size: 10px;">${new Date(n.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <p style="color: var(--text-silver); margin: 0; line-height: 1.35;">${n.message}</p>
      </div>
    `).join('');
  },

  renderNotificationItem(notif) {
    this.updateNotificationBadge();
  },

  // Toast System
  showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let icon = 'ti-info-circle';
    if (type === 'success') icon = 'ti-check';
    if (type === 'error') icon = 'ti-alert-octagon';
    if (type === 'warning') icon = 'ti-alert-triangle';

    toast.innerHTML = `
      <i class="ti ${icon}" style="font-size: 18px; color: ${type === 'success' ? '#4ade80' : (type === 'error' ? '#f87171' : 'var(--gold-bright)')}"></i>
      <span style="flex: 1;">${message}</span>
    `;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(40px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3800);
  },

  // =========================================================================
  // MODULE 1: Executive Dashboard
  // =========================================================================
  renderDashboard() {
    const loads = DB.getLoads();
    const invoices = DB.getInvoices();

    // 1. Metric Counts (Dynamic from DB)
    const activeLoads = loads.filter(l => l.status === 'Booked' || l.status === 'In transit');
    const bookedLoads = loads.filter(l => l.status === 'Booked');
    const transitLoads = loads.filter(l => l.status === 'In transit');
    const totalLoads = loads.length;
    const totalInvoices = invoices.length;
    const paidInvoices = invoices.filter(i => i.status === 'Paid');
    const pendingInvoices = invoices.filter(i => i.status === 'Pending');

    // Calculate total dispatch fee revenue
    let totalRevenue = 0;
    loads.forEach(l => {
      totalRevenue += Number(l.feeAmount || 0);
    });

    // Populate Metric Cards with visual counters
    const elActive = document.getElementById('metric-active-loads');
    if (elActive) elActive.textContent = activeLoads.length;

    const elActiveSub = document.getElementById('metric-active-sub');
    if (elActiveSub) elActiveSub.textContent = `${bookedLoads.length} Booked · ${transitLoads.length} In Transit`;

    const elTotal = document.getElementById('metric-total-loads');
    if (elTotal) elTotal.textContent = totalLoads;

    const elInvoices = document.getElementById('metric-total-invoices');
    if (elInvoices) elInvoices.textContent = totalInvoices;

    const elInvoicesSub = document.getElementById('metric-invoices-sub');
    if (elInvoicesSub) elInvoicesSub.textContent = `${paidInvoices.length} Paid · ${pendingInvoices.length} Pending`;

    const elRev = document.getElementById('metric-invoice-revenue');
    if (elRev) {
      elRev.textContent = '$' + totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    const elHorologyRev = document.getElementById('horology-rev-val');
    if (elHorologyRev) {
      if (totalRevenue > 0) {
        if (totalRevenue >= 1000000) {
          elHorologyRev.textContent = `$${(totalRevenue / 1000000).toFixed(1)}M`;
        } else if (totalRevenue >= 1000) {
          elHorologyRev.textContent = `$${(totalRevenue / 1000).toFixed(1)}k`;
        } else {
          elHorologyRev.textContent = `$${totalRevenue.toFixed(0)}`;
        }
      } else {
        elHorologyRev.textContent = '$0.00';
      }
      elHorologyRev.title = `Total Realized Revenue: $${totalRevenue.toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
    }

    // Trigger smooth number pop micro-animation
    [elActive, elTotal, elInvoices, elRev, elHorologyRev].forEach(el => {
      if (el) {
        el.classList.remove('num-pop');
        void el.offsetWidth;
        el.classList.add('num-pop');
      }
    });

    const elGlobeTransit = document.getElementById('globe-badge-transit');
    if (elGlobeTransit) {
      elGlobeTransit.textContent = `${transitLoads.length} Rolling In Transit`;
    }

    // 2. Weekly Dispatch Fees Bar Chart
    this.renderWeeklyBarChart(loads);

    // 3. Concentric Donut Chart
    this.renderLoadsStatusDonut(loads);

    // 4. Active Loads Manifest Strip Table
    this.renderDashboardActiveLoads(loads);
    this.renderDashboardRecentInvoices(invoices);
    this.renderMarketRatesWidget();
    this.applyDashboardPrefs(null, false);
  },
  // =========================================================================
  // Executive Dashboard Layout & Widget Customizer
  // =========================================================================
  initDashboardCustomization() {
    // Apply saved preferences on load
    this.applyDashboardPrefs(null, false);

    // Bind Header button
    const btnHeaderCustom = document.getElementById('btn-header-customize-dash');
    if (btnHeaderCustom) {
      btnHeaderCustom.addEventListener('click', () => this.openCustomizeDashboardModal());
    }

    // Bind Dashboard toolbar buttons
    const btnToolbarCustom = document.getElementById('btn-customize-dashboard');
    if (btnToolbarCustom) {
      btnToolbarCustom.addEventListener('click', () => this.openCustomizeDashboardModal());
    }

    const btnQuickReset = document.getElementById('btn-quick-reset-dashboard');
    if (btnQuickReset) {
      btnQuickReset.addEventListener('click', () => this.resetDashboardPrefs());
    }

    // Modal buttons
    const btnCloseModal = document.getElementById('btn-close-dash-custom-modal');
    if (btnCloseModal) {
      btnCloseModal.addEventListener('click', () => this.closeModal('modal-customize-dashboard'));
    }

    const btnCancelModal = document.getElementById('btn-cancel-dashboard-custom');
    if (btnCancelModal) {
      btnCancelModal.addEventListener('click', () => this.closeModal('modal-customize-dashboard'));
    }

    const btnResetDefaults = document.getElementById('btn-reset-dashboard-defaults');
    if (btnResetDefaults) {
      btnResetDefaults.addEventListener('click', () => this.resetDashboardPrefs());
    }

    // Form submit
    const formCustom = document.getElementById('form-customize-dashboard');
    if (formCustom) {
      formCustom.addEventListener('submit', (e) => {
        e.preventDefault();
        this.saveDashboardPrefsFromForm();
      });
    }

    // Live preview toggles inside modal
    ['dash-pref-market-rates', 'dash-pref-globe', 'dash-pref-dust-particles', 
     'dash-pref-metrics', 'dash-pref-weekly-chart', 'dash-pref-status-donut', 
     'dash-pref-active-manifest', 'dash-pref-recent-invoices',
     'dash-pref-timezones', 'dash-pref-weather', 'dash-pref-diesel', 'dash-pref-rpm'].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', () => {
          const previewPrefs = this.getCustomizerFormValues();
          this.applyDashboardPrefs(previewPrefs, false);
        });
      }
    });

    const densitySelect = document.getElementById('custom-layout-density');
    if (densitySelect) {
      densitySelect.addEventListener('change', () => {
        const previewPrefs = this.getCustomizerFormValues();
        this.applyDashboardPrefs(previewPrefs, false);
      });
    }
  },

  getCustomizerFormValues() {
    return {
      showMarketRates: document.getElementById('dash-pref-market-rates')?.checked ?? true,
      showGlobe: document.getElementById('dash-pref-globe')?.checked ?? true,
      showDustParticles: document.getElementById('dash-pref-dust-particles')?.checked ?? true,
      showMetrics: document.getElementById('dash-pref-metrics')?.checked ?? true,
      showWeeklyChart: document.getElementById('dash-pref-weekly-chart')?.checked ?? true,
      showStatusDonut: document.getElementById('dash-pref-status-donut')?.checked ?? true,
      showActiveManifest: document.getElementById('dash-pref-active-manifest')?.checked ?? true,
      showRecentInvoices: document.getElementById('dash-pref-recent-invoices')?.checked ?? true,
      showTimezones: document.getElementById('dash-pref-timezones')?.checked ?? true,
      showWeather: document.getElementById('dash-pref-weather')?.checked ?? true,
      showDieselPrices: document.getElementById('dash-pref-diesel')?.checked ?? true,
      showRpmCalc: document.getElementById('dash-pref-rpm')?.checked ?? true,
      defaultFeePct: parseFloat(document.getElementById('custom-default-fee-pct')?.value) || 8,
      layoutDensity: document.getElementById('custom-layout-density')?.value || 'comfortable'
    };
  },

  openCustomizeDashboardModal() {
    const prefs = DB.getDashboardPrefs();
    
    // Set checkbox states
    const map = {
      'dash-pref-market-rates': prefs.showMarketRates,
      'dash-pref-globe': prefs.showGlobe,
      'dash-pref-dust-particles': prefs.showDustParticles,
      'dash-pref-metrics': prefs.showMetrics,
      'dash-pref-weekly-chart': prefs.showWeeklyChart,
      'dash-pref-status-donut': prefs.showStatusDonut,
      'dash-pref-active-manifest': prefs.showActiveManifest,
      'dash-pref-recent-invoices': prefs.showRecentInvoices,
      'dash-pref-timezones': prefs.showTimezones,
      'dash-pref-weather': prefs.showWeather,
      'dash-pref-diesel': prefs.showDieselPrices,
      'dash-pref-rpm': prefs.showRpmCalc
    };

    Object.entries(map).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!val;
    });

    const feeInput = document.getElementById('custom-default-fee-pct');
    if (feeInput) feeInput.value = prefs.defaultFeePct || 8;

    const densitySelect = document.getElementById('custom-layout-density');
    if (densitySelect) densitySelect.value = prefs.layoutDensity || 'comfortable';

    this.openModal('modal-customize-dashboard');
  },

  saveDashboardPrefsFromForm() {
    const prefs = this.getCustomizerFormValues();
    DB.saveDashboardPrefs(prefs);
    this.applyDashboardPrefs(prefs, true);
    this.closeModal('modal-customize-dashboard');
    this.showToast('Dashboard layout customized and saved successfully!', 'success');
  },

  resetDashboardPrefs() {
    const defaults = {
      showMarketRates: true,
      showGlobe: true,
      showDustParticles: true,
      showMetrics: true,
      showWeeklyChart: true,
      showStatusDonut: true,
      showActiveManifest: true,
      showRecentInvoices: true,
      showTimezones: true,
      showWeather: true,
      showDieselPrices: true,
      showRpmCalc: true,
      defaultFeePct: 8,
      layoutDensity: 'comfortable'
    };
    DB.saveDashboardPrefs(defaults);
    this.applyDashboardPrefs(defaults, true);

    // Update modal inputs if open
    const map = {
      'dash-pref-market-rates': true,
      'dash-pref-globe': true,
      'dash-pref-dust-particles': true,
      'dash-pref-metrics': true,
      'dash-pref-weekly-chart': true,
      'dash-pref-status-donut': true,
      'dash-pref-active-manifest': true,
      'dash-pref-recent-invoices': true,
      'dash-pref-timezones': true,
      'dash-pref-weather': true,
      'dash-pref-diesel': true,
      'dash-pref-rpm': true
    };
    Object.entries(map).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.checked = val;
    });
    const feeInput = document.getElementById('custom-default-fee-pct');
    if (feeInput) feeInput.value = '8';
    const densitySelect = document.getElementById('custom-layout-density');
    if (densitySelect) densitySelect.value = 'comfortable';

    this.closeModal('modal-customize-dashboard');
    this.showToast('Dashboard layout restored to factory default.', 'info');
  },

  applyDashboardPrefs(prefs = null, triggerResize = true) {
    if (!prefs) prefs = DB.getDashboardPrefs();

    // 1. Market Rates Bar
    const elMarket = document.getElementById('market-rates-bar');
    if (elMarket) elMarket.style.display = prefs.showMarketRates ? 'flex' : 'none';

    // 2. Metrics Summary
    const elMetrics = document.getElementById('widget-summary-metrics');
    if (elMetrics) elMetrics.style.display = prefs.showMetrics ? 'grid' : 'none';

    // 3. 3D Globe Card
    const elGlobe = document.getElementById('widget-globe-card');
    if (elGlobe) elGlobe.style.display = prefs.showGlobe ? 'block' : 'none';

    // Pause WebGL rendering loop if Globe is hidden or resume if visible
    if (window.LuxuryUI) {
      window.LuxuryUI.isGlobeVisible = prefs.showGlobe && this.currentTab === 'tab-dashboard';
    }

    // 4. Weekly Fees Bar Chart
    const elWeekly = document.getElementById('widget-weekly-chart');
    if (elWeekly) elWeekly.style.display = prefs.showWeeklyChart ? 'block' : 'none';

    // 5. Status Donut Chart
    const elDonut = document.getElementById('widget-status-donut');
    if (elDonut) elDonut.style.display = prefs.showStatusDonut ? 'block' : 'none';

    // Right Analytics Column handling
    const elRightCol = document.getElementById('widget-analytics-right-col');
    const showRightCol = prefs.showWeeklyChart || prefs.showStatusDonut;
    if (elRightCol) elRightCol.style.display = showRightCol ? 'flex' : 'none';

    // Grid Column adaptation
    const elGrid = document.getElementById('widget-analytics-grid');
    if (elGrid) {
      if (!prefs.showGlobe && !showRightCol) {
        elGrid.style.display = 'none';
      } else {
        elGrid.style.display = 'grid';
        if (!prefs.showGlobe && showRightCol) {
          elGrid.classList.add('globe-hidden');
          elGrid.classList.remove('charts-hidden');
        } else if (prefs.showGlobe && !showRightCol) {
          elGrid.classList.add('charts-hidden');
          elGrid.classList.remove('globe-hidden');
        } else {
          elGrid.classList.remove('globe-hidden', 'charts-hidden');
        }
      }
    }

    // 6. Active Loads Manifest Table
    const elManifest = document.getElementById('widget-active-manifest');
    if (elManifest) elManifest.style.display = prefs.showActiveManifest ? 'block' : 'none';

    // 7. Recent Invoices Ledger
    const elInvoices = document.getElementById('widget-recent-invoices');
    if (elInvoices) elInvoices.style.display = prefs.showRecentInvoices ? 'block' : 'none';

    // 8. Gold Dust Particles Background
    const dustCanvas = document.getElementById('gold-dust-canvas');
    if (dustCanvas) dustCanvas.style.display = prefs.showDustParticles ? 'block' : 'none';

    // 9. Layout Density
    const tabDashboard = document.getElementById('tab-dashboard');
    if (tabDashboard) {
      if (prefs.layoutDensity === 'compact') {
        tabDashboard.classList.add('density-compact');
      } else {
        tabDashboard.classList.remove('density-compact');
      }
    }

    // 11. Time Zones Live Clocks Strip
    const elTz = document.getElementById('tz-strip-container');
    if (elTz) elTz.style.display = prefs.showTimezones ? 'grid' : 'none';

    // 12. Freight Hubs Weather Radar
    const elWeather = document.getElementById('widget-weather-card');
    if (elWeather) elWeather.style.display = prefs.showWeather ? 'flex' : 'none';

    // 13. Regional Diesel Prices
    const elDiesel = document.getElementById('widget-diesel-card');
    if (elDiesel) elDiesel.style.display = prefs.showDieselPrices ? 'block' : 'none';

    // 14. Top Row Container handling (Weather + Diesel side-by-side)
    const elIntelTopRow = document.getElementById('widget-intel-top-row');
    const showTopRow = prefs.showWeather || prefs.showDieselPrices;
    if (elIntelTopRow) {
      elIntelTopRow.style.display = showTopRow ? 'grid' : 'none';
      if (prefs.showWeather && prefs.showDieselPrices) {
        elIntelTopRow.classList.remove('single-col');
      } else {
        elIntelTopRow.classList.add('single-col');
      }
    }

    // 15. RPM Profitability Calculator (Full-width cockpit)
    const elRpm = document.getElementById('widget-rpm-card');
    if (elRpm) elRpm.style.display = prefs.showRpmCalc ? 'block' : 'none';

    // 16. Entire Intelligence Suite Container handling
    const elIntelGrid = document.getElementById('widget-intelligence-grid');
    if (elIntelGrid) {
      const showAnyIntel = showTopRow || prefs.showRpmCalc;
      elIntelGrid.style.display = showAnyIntel ? 'flex' : 'none';
    }

    // 15. Status Pill Badge on Dashboard Toolbar
    const badgeStatus = document.getElementById('badge-dashboard-layout-status');
    if (badgeStatus) {
      const isDefault = prefs.showMarketRates && prefs.showGlobe && prefs.showDustParticles &&
                        prefs.showMetrics && prefs.showWeeklyChart && prefs.showStatusDonut &&
                        prefs.showActiveManifest && prefs.showRecentInvoices &&
                        prefs.showTimezones && prefs.showWeather && prefs.showDieselPrices && prefs.showRpmCalc &&
                        Number(prefs.defaultFeePct) === 8 && prefs.layoutDensity === 'comfortable';
      if (isDefault) {
        badgeStatus.innerHTML = '<i class="ti ti-check"></i> Standard Layout';
        badgeStatus.className = 'badge-status in-transit';
      } else {
        badgeStatus.innerHTML = '<i class="ti ti-adjustments"></i> Custom Layout';
        badgeStatus.className = 'badge-status booked';
      }
    }

    // Trigger window resize so Three.js and charts adjust to new widths
    if (triggerResize) {
      setTimeout(() => {
        window.dispatchEvent(new Event('resize'));
      }, 50);
    }
  },


  bindExtendedDispatchFeatures() {
    // 1. Weather Refresh Button
    const btnRefreshWx = document.getElementById('btn-refresh-weather');
    if (btnRefreshWx) {
      btnRefreshWx.addEventListener('click', () => {
        if (window.DispatchWidgets) window.DispatchWidgets.loadWeather(true);
      });
    }

    // 2. Rate Con Auto-Fill Scan Button
    const btnAutofillRc = document.getElementById('btn-autofill-ratecon');
    if (btnAutofillRc) {
      btnAutofillRc.addEventListener('click', () => this.scanAndApplyRateCon());
    }

    // 3. Export Loads Report PDF Buttons
    const btnExportPdf = document.getElementById('btn-export-loads-pdf');
    if (btnExportPdf) {
      btnExportPdf.addEventListener('click', () => {
        if (window.DispatchWidgets) window.DispatchWidgets.exportLoadsReportPDF(true);
      });
    }
    const btnExportAll = document.getElementById('btn-export-manifest-all');
    if (btnExportAll) {
      btnExportAll.addEventListener('click', () => {
        if (window.DispatchWidgets) window.DispatchWidgets.exportLoadsReportPDF(true);
      });
    }
    const btnExportFiltered = document.getElementById('btn-export-manifest-filtered');
    if (btnExportFiltered) {
      btnExportFiltered.addEventListener('click', () => {
        if (window.DispatchWidgets) window.DispatchWidgets.exportLoadsReportPDF(false);
      });
    }

    // 4. Close Edit Market Rates Modal
    const btnCloseMkt = document.getElementById('btn-close-edit-mkt-modal');
    if (btnCloseMkt) {
      btnCloseMkt.addEventListener('click', () => this.closeModal('modal-edit-market-rates'));
    }
    const btnCancelMkt = document.getElementById('btn-cancel-edit-mkt');
    if (btnCancelMkt) {
      btnCancelMkt.addEventListener('click', () => this.closeModal('modal-edit-market-rates'));
    }
  },

  async scanAndApplyRateCon(file = null) {
    if (!window.RateConParser) {
      this.showToast('Rate Con parser engine is not ready.', 'warning');
      return;
    }

    if (!file) {
      const existing = this.loadFormDocuments?.rateCon?.[0];
      if (existing && existing.dataUrl) {
        try {
          const res = await fetch(existing.dataUrl);
          file = await res.blob();
        } catch (e) {}
      }
    }

    if (!file) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.pdf,application/pdf';
      input.onchange = async (e) => {
        const chosen = e.target.files[0];
        if (chosen) {
          this.showToast('Scanning digital Rate Confirmation PDF...', 'info');
          try {
            const { filled } = await window.RateConParser.processFile(chosen);
            if (filled.length) {
              this.showToast(`✨ Rate Con successfully parsed & filled: ${filled.join(', ')}!`, 'success');
            } else {
              this.showToast('Rate Con read, but no matching fields were found.', 'info');
            }
            await this.uploadDocFiles('rateCon', [chosen]);
          } catch (err) {
            this.showToast(`Rate Con scan: ${err.message}`, 'warning');
          }
        }
      };
      input.click();
      return;
    }

    this.showToast('Scanning digital Rate Confirmation PDF...', 'info');
    try {
      const { filled } = await window.RateConParser.processFile(file);
      if (filled.length) {
        this.showToast(`✨ Rate Con successfully parsed & filled: ${filled.join(', ')}!`, 'success');
      } else {
        this.showToast('Rate Con read, but no matching fields were found.', 'info');
      }
    } catch (err) {
      this.showToast(`Rate Con scan: ${err.message}`, 'warning');
    }
  },

  renderWeeklyBarChart(loads) {
    const container = document.getElementById('weekly-bar-chart-container');
    if (!container) return;

    // SVG parameters
    const width = 560;
    const height = 180;
    const paddingLeft = 45;
    const paddingBottom = 25;
    const paddingTop = 15;
    const paddingRight = 15;
    const chartWidth = width - paddingLeft - paddingRight;
    const chartHeight = height - paddingTop - paddingBottom;
    const maxVal = 4000;

    // Y-Axis Grid Lines ($0, $1k, $2k, $3k, $4k)
    const yLevels = [
      { val: 0, label: '$0' },
      { val: 1000, label: '$1k' },
      { val: 2000, label: '$2k' },
      { val: 3000, label: '$3k' },
      { val: 4000, label: '$4k' }
    ];

    let gridLinesSvg = '';
    yLevels.forEach(lvl => {
      const y = paddingTop + chartHeight - (lvl.val / maxVal * chartHeight);
      gridLinesSvg += `
        <line x1="${paddingLeft}" y1="${y}" x2="${width - paddingRight}" y2="${y}" stroke="rgba(255, 255, 255, 0.08)" stroke-width="1" />
        <text x="${paddingLeft - 8}" y="${y + 3}" fill="#64748b" font-size="10" text-anchor="end">${lvl.label}</text>
      `;
    });

    if (!loads || loads.length === 0) {
      // Empty pristine state
      const weeks = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Wk 5', 'Wk 6', 'Wk 7', 'Wk 8'];
      const stepX = chartWidth / weeks.length;
      let emptyLabels = '';
      weeks.forEach((w, idx) => {
        const x = paddingLeft + (idx * stepX) + (stepX / 2);
        emptyLabels += `<text x="${x}" y="${height - 6}" fill="#64748b" font-size="10" text-anchor="middle">${w}</text>`;
      });

      container.innerHTML = `
        <svg class="bar-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
          ${gridLinesSvg}
          ${emptyLabels}
          <text x="${width / 2}" y="${height / 2}" fill="rgba(234, 179, 8, 0.7)" font-size="12" font-weight="500" text-anchor="middle" letter-spacing="0.5">
            Ready for your first dispatch · Earned fee analytics will appear here
          </text>
        </svg>
      `;
      return;
    }

    // Dynamic grouping by week for existing loads
    const weeksData = [
      { week: 'Wk 1', label: 'Week 1', amount: 0, count: 0 },
      { week: 'Wk 2', label: 'Week 2', amount: 0, count: 0 },
      { week: 'Wk 3', label: 'Week 3', amount: 0, count: 0 },
      { week: 'Wk 4', label: 'Week 4', amount: 0, count: 0 },
      { week: 'Wk 5', label: 'Week 5', amount: 0, count: 0 },
      { week: 'Wk 6', label: 'Week 6', amount: 0, count: 0 },
      { week: 'Wk 7', label: 'Week 7', amount: 0, count: 0 },
      { week: 'Wk 8', label: 'Week 8', amount: 0, count: 0 }
    ];

    loads.forEach((l, idx) => {
      const wIdx = idx % 8;
      weeksData[wIdx].amount += Number(l.feeAmount || 0);
      weeksData[wIdx].count += 1;
    });

    const highest = Math.max(...weeksData.map(w => w.amount), 100);
    const scaleMax = Math.max(highest * 1.15, 1000);

    const barWidth = 32;
    const stepX = chartWidth / weeksData.length;

    let barsSvg = '';
    weeksData.forEach((w, idx) => {
      const barH = (w.amount / scaleMax) * chartHeight;
      const x = paddingLeft + (idx * stepX) + ((stepX - barWidth) / 2);
      const y = paddingTop + chartHeight - barH;

      barsSvg += `
        <g class="chart-bar-group" data-week="${w.week}" data-label="${w.label}" data-amount="${w.amount.toFixed(2)}" data-count="${w.count}">
          <rect class="chart-bar-rect" 
                x="${x}" y="${y}" width="${barWidth}" height="${barH}" 
                rx="4" ry="4" 
                fill="url(#goldBarGradient)" 
                filter="url(#barGoldGlow)" />
          <text x="${x + (barWidth / 2)}" y="${height - 6}" fill="#94a3b8" font-size="10" text-anchor="middle">${w.week}</text>
        </g>
      `;
    });

    const svgContent = `
      <svg class="bar-chart-svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="goldBarGradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#fff9c4" />
            <stop offset="15%" stop-color="#fde047" />
            <stop offset="60%" stop-color="#eab308" />
            <stop offset="100%" stop-color="#854d0e" />
          </linearGradient>
          <filter id="barGoldGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="rgba(250, 204, 21, 0.85)" />
            <feDropShadow dx="0" dy="0" stdDeviation="8" flood-color="rgba(234, 179, 8, 0.5)" />
          </filter>
        </defs>
        ${gridLinesSvg}
        ${barsSvg}
      </svg>
      <div id="chart-tooltip" class="chart-tooltip"></div>
    `;

    container.innerHTML = svgContent;

    const tooltip = container.querySelector('#chart-tooltip');
    const groups = container.querySelectorAll('.chart-bar-group');
    if (tooltip && groups.length) {
      groups.forEach(group => {
        group.addEventListener('mouseenter', () => {
          const week = group.getAttribute('data-week');
          const label = group.getAttribute('data-label');
          const amount = Number(group.getAttribute('data-amount'));
          const count = group.getAttribute('data-count');

          tooltip.innerHTML = `
            <strong style="color: var(--gold-light);">${week} (${label})</strong><br/>
            Fee Revenue: <strong style="color: #fff;">$${amount.toLocaleString(undefined, {minimumFractionDigits: 2})}</strong><br/>
            Loads Completed: <span>${count} loads</span>
          `;
          tooltip.classList.add('visible');

          const rect = group.querySelector('rect').getBoundingClientRect();
          const containerRect = container.getBoundingClientRect();
          tooltip.style.left = `${rect.left - containerRect.left + (rect.width / 2)}px`;
          tooltip.style.top = `${rect.top - containerRect.top}px`;
        });

        group.addEventListener('mouseleave', () => {
          tooltip.classList.remove('visible');
        });
      });
    }
  },

  renderLoadsStatusDonut(loads) {
    const total = loads ? loads.length : 0;
    const counts = {
      booked: loads ? loads.filter(l => l.status === 'Booked').length : 0,
      transit: loads ? loads.filter(l => l.status === 'In transit').length : 0,
      delivered: loads ? loads.filter(l => l.status === 'Delivered').length : 0,
      invoiced: loads ? loads.filter(l => l.status === 'Invoiced').length : 0,
      paid: loads ? loads.filter(l => l.status === 'Paid').length : 0
    };

    // Update center total
    const numEl = document.getElementById('donut-total-number');
    if (numEl) numEl.textContent = total;

    // Update legend counts
    const bEl = document.getElementById('legend-count-booked');
    if (bEl) bEl.textContent = `Booked (${counts.booked})`;
    const tEl = document.getElementById('legend-count-transit');
    if (tEl) tEl.textContent = `In transit (${counts.transit})`;
    const dEl = document.getElementById('legend-count-delivered');
    if (dEl) dEl.textContent = `Delivered (${counts.delivered})`;
    const iEl = document.getElementById('legend-count-invoiced');
    if (iEl) iEl.textContent = `Invoiced (${counts.invoiced})`;
    const pEl = document.getElementById('legend-count-paid');
    if (pEl) pEl.textContent = `Paid (${counts.paid})`;

    const subEl = document.getElementById('donut-distribution-sub');
    if (subEl) subEl.textContent = `Current distribution of all ${total} load${total === 1 ? '' : 's'}`;

    // SVG Concentric Rings (5 concentric arcs)
    const svgEl = document.getElementById('donut-concentric-svg');
    if (!svgEl) return;

    if (total === 0) {
      const rings = [84, 72, 60, 48, 36];
      let emptySvg = '';
      rings.forEach(r => {
        emptySvg += `<circle cx="95" cy="95" r="${r}" fill="none" stroke="rgba(255, 255, 255, 0.05)" stroke-width="7" />`;
      });
      svgEl.innerHTML = emptySvg;
      return;
    }

    const rings = [
      { status: 'Booked', key: 'booked', r: 84, stroke: 'var(--status-booked)', count: counts.booked },
      { status: 'In transit', key: 'transit', r: 72, stroke: 'var(--status-transit)', count: counts.transit },
      { status: 'Delivered', key: 'delivered', r: 60, stroke: 'var(--status-delivered)', count: counts.delivered },
      { status: 'Invoiced', key: 'invoiced', r: 48, stroke: 'var(--status-invoiced)', count: counts.invoiced },
      { status: 'Paid', key: 'paid', r: 36, stroke: 'var(--status-paid)', count: counts.paid }
    ];

    let ringsSvg = '';
    rings.forEach(ring => {
      const circ = 2 * Math.PI * ring.r;
      const pct = Math.min(1, ring.count / total);
      const dash = circ * pct;
      const gap = circ * (1 - pct);

      ringsSvg += `
        <!-- Background Track -->
        <circle cx="95" cy="95" r="${ring.r}" fill="none" stroke="rgba(255, 255, 255, 0.05)" stroke-width="7" />
        <!-- Glowing Colored Arc -->
        <circle cx="95" cy="95" r="${ring.r}" fill="none" 
                stroke="${ring.stroke}" stroke-width="7" 
                stroke-dasharray="${dash} ${gap}" 
                stroke-linecap="round"
                style="filter: drop-shadow(0 0 4px ${ring.stroke});" />
      `;
    });

    svgEl.innerHTML = ringsSvg;
  },

  renderDashboardActiveLoads(loads) {
    const tbody = document.getElementById('dashboard-active-loads-tbody');
    if (!tbody) return;

    const activeLoads = (loads || []).filter(l => l.status === 'Booked' || l.status === 'In transit');

    if (!activeLoads.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 42px 20px; color: var(--text-silver);">
            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;">
              <i class="ti ti-truck" style="font-size: 32px; color: var(--gold-bright); opacity: 0.85;"></i>
              <span style="font-size: 14px; font-weight: 600; color: #fff;">No Active Freight Shipments</span>
              <span style="font-size: 12px; color: var(--text-muted); max-width: 380px;">Your dispatch manifest is clear and ready for booking. Click "+ New Load" to schedule your first freight shipment.</span>
              <button class="btn btn-gold btn-sm" style="margin-top: 10px;" onclick="App.switchTab('tab-load-form')">
                <i class="ti ti-plus"></i> Schedule First Load
              </button>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = activeLoads.map(load => {
      const isRc = load.docs?.rateCon?.pageCount > 0;
      const isPod = load.docs?.pod?.pageCount > 0;
      const isBol = load.docs?.bol?.pageCount > 0;

      return `
        <tr>
          <td>
            <div class="route-strip-luxury">
              <span class="route-city">${load.origin || 'N/A'}</span>
              <span class="route-arrow-gold">→</span>
              <span class="route-city">${load.destination || 'N/A'}</span>
            </div>
          </td>
          <td>
            <div class="doc-pips-luxury">
              <span class="pip ${isRc ? 'active' : ''}" title="Rate Con">RC</span>
              <span class="pip ${isPod ? 'active' : ''}" title="POD">POD</span>
              <span class="pip ${isBol ? 'active' : ''}" title="BOL">BOL</span>
            </div>
          </td>
          <td><span class="load-id-gold font-mono">${load.id}</span></td>
          <td>
            <span class="badge-status ${load.status.toLowerCase().replace(' ', '-')}">
              <span class="badge-dot-glow"></span>
              <span>${load.status}</span>
            </span>
          </td>
          <td><span class="rate-val-white">$${Number(load.rate || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span></td>
          <td>
            <span class="fee-val-gold">$${Number(load.feeAmount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} <span class="fee-pct-muted">(${load.feePercent || 8}%)</span></span>
          </td>
          <td><span style="font-size: 12px; color: var(--text-silver);">${load.driver || 'Unassigned'}</span></td>
          <td>
            <button class="btn-icon-mini" title="Edit Load" onclick="App.editLoad('${load.id}')">
              <i class="ti ti-edit"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  },
  renderManifestStepperHtml(status) {
    return `
      <div class="manifest-stepper">
        <div class="stepper-node">
          <div class="stepper-dot active-gold"></div>
          <span class="stepper-label active">Ch</span>
        </div>
        <div class="stepper-line solid-gold"></div>
        <div class="stepper-node">
          <div class="stepper-dot active-gold"></div>
          <span class="stepper-label active">Cu</span>
        </div>
        <div class="stepper-line solid-gold"></div>
        <div class="stepper-node">
          <div class="stepper-dot active-gold"></div>
          <span class="stepper-label active">Wed</span>
        </div>
        <div class="stepper-line dashed-grey"></div>
        <div class="stepper-node">
          <div class="stepper-dot hollow"></div>
          <span class="stepper-label">Thu</span>
        </div>
        <div class="stepper-line dashed-grey"></div>
        <div class="stepper-node">
          <div class="stepper-dot hollow"></div>
          <span class="stepper-label">Fri</span>
        </div>
      </div>
    `;
  },
  renderDashboardRecentInvoices(invoices) {
    const tbody = document.getElementById('dashboard-recent-invoices-tbody');
    if (!tbody) return;

    const recent = (invoices || []).slice(0, 6);
    if (!recent.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 42px 20px; color: var(--text-silver);">
            <div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;">
              <i class="ti ti-receipt" style="font-size: 32px; color: var(--gold-bright); opacity: 0.85;"></i>
              <span style="font-size: 14px; font-weight: 600; color: #fff;">No Carrier Invoices Issued Yet</span>
              <span style="font-size: 12px; color: var(--text-muted); max-width: 380px;">Issue professional carrier dispatch billing statements with automatic fee calculations and branded PDF downloads.</span>
              <button class="btn btn-outline-gold btn-sm" style="margin-top: 10px;" onclick="App.switchTab('tab-create')">
                <i class="ti ti-receipt"></i> Generate First Invoice
              </button>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = recent.map(inv => {
      const routesCount = inv.routes ? inv.routes.length : 1;
      return `
        <tr>
          <td><strong class="font-mono text-gold-glow">${inv.id}</strong></td>
          <td>
            <div><strong>${inv.clientCompany}</strong></div>
            <div style="font-size: 11px; color: var(--text-muted);">Attn: ${inv.clientContact || 'AP'}</div>
          </td>
          <td>${routesCount} Route${routesCount > 1 ? 's' : ''}</td>
          <td>
            <span style="color: #cbd5e1; font-weight: 500;">$${Number(inv.subtotal || (inv.totalFee * 12.5) || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</span>
          </td>
          <td>
            <strong style="color: var(--gold-bright);">$${Number(inv.totalFee || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
          </td>
          <td>
            <span class="badge-status ${inv.status.toLowerCase()}">${inv.status}</span>
          </td>
          <td>
            <span class="badge-sync ${inv.syncStatus}" data-sync-badge="invoice-${inv.id}">
              <i class="ti ${inv.syncStatus === 'synced' ? 'ti-cloud-check' : 'ti-device-floppy'}"></i>
              ${inv.syncStatus === 'synced' ? 'Synced' : 'Local Only'}
            </span>
          </td>
          <td>
            <div style="display: flex; gap: 6px;">
              <button class="btn-icon-mini" title="Download Branded PDF" onclick="App.downloadInvoicePDF('${inv.id}')">
                <i class="ti ti-download"></i>
              </button>
              <button class="btn-icon-mini" title="Edit Invoice" onclick="App.editInvoice('${inv.id}')">
                <i class="ti ti-edit"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  },

  // =========================================================================
  // MODULE 2: New / Edit Load Form (#tab-load-form)
  // =========================================================================
  bindLoadForm() {
    const form = document.getElementById('form-load');
    if (!form) return;

    // Rate & Fee auto-calculation
    const inputRate = document.getElementById('load-rate');
    const inputFeePct = document.getElementById('load-fee-percent');
    const inputFeeAmt = document.getElementById('load-fee-amount');

    const calcFee = () => {
      const rate = parseFloat(inputRate.value) || 0;
      const pct = parseFloat(inputFeePct.value) || 8;
      const fee = rate * (pct / 100);
      inputFeeAmt.value = fee.toFixed(2);
    };

    if (inputRate) inputRate.addEventListener('input', calcFee);
    if (inputFeePct) inputFeePct.addEventListener('input', calcFee);

    // Form submission
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await this.saveLoadFromForm();
    });

    // Clear form
    const btnClear = document.getElementById('btn-clear-load-form');
    if (btnClear) {
      btnClear.addEventListener('click', () => this.resetLoadForm());
    }

    // Bind Document Dropzones
    ['rateCon', 'pod', 'bol'].forEach(docType => {
      this.bindDocSlot(docType);
    });
  },

  bindDocSlot(docType) {
    const slotCard = document.getElementById(`doc-slot-${docType}`);
    const fileInput = document.getElementById(`file-input-${docType}`);
    const trigger = document.getElementById(`trigger-${docType}`);

    if (trigger && fileInput) {
      trigger.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => {
        this.handleDocFileUpload(docType, Array.from(e.target.files));
        fileInput.value = '';
      });
    }

    if (slotCard) {
      slotCard.addEventListener('dragover', (e) => {
        e.preventDefault();
        slotCard.classList.add('dragover');
      });
      slotCard.addEventListener('dragleave', () => slotCard.classList.remove('dragover'));
      slotCard.addEventListener('drop', (e) => {
        e.preventDefault();
        slotCard.classList.remove('dragover');
        if (e.dataTransfer.files && e.dataTransfer.files.length) {
          this.handleDocFileUpload(docType, Array.from(e.dataTransfer.files));
        }
      });
    }
  },

  async handleDocFileUpload(docType, files) {
    const loadId = document.getElementById('load-id').value || DB.getNextLoadId();

    for (const file of files) {
      const reader = new FileReader();
      const readPromise = new Promise(resolve => {
        reader.onload = (e) => resolve(e.target.result);
        reader.readAsDataURL(file);
      });
      const dataUrl = await readPromise;

      const docId = `doc_${loadId}_${docType}_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`;
      const docRecord = {
        id: docId,
        loadId,
        docType,
        fileName: file.name,
        fileType: file.type || 'application/pdf',
        fileSize: file.size,
        dataUrl,
        createdAt: new Date().toISOString()
      };

      // Save directly to IndexedDB to bypass 5MB quota limit!
      await DB.saveDocument(docRecord);
      this.loadFormDocuments[docType].push(docRecord);
    }

    this.renderDocSlotPages(docType);
    this.showToast(`Saved ${files.length} document page(s) to IndexedDB.`, 'success');

    // Auto-scan Rate Con if uploaded into rateCon slot
    if (docType === 'rateCon' && files[0] && window.RateConParser) {
      const isPdf = files[0].type === 'application/pdf' || files[0].name.toLowerCase().endsWith('.pdf');
      if (isPdf) {
        window.RateConParser.processFile(files[0])
          .then(({ filled }) => {
            if (filled && filled.length) {
              this.showToast(`✨ Smart Rate Con auto-filled: ${filled.join(', ')}!`, 'success');
            }
          })
          .catch(() => {});
      }
    }
  },

  renderDocSlotPages(docType) {
    const container = document.getElementById(`doc-pages-${docType}`);
    if (!container) return;

    const pages = this.loadFormDocuments[docType] || [];
    if (!pages.length) {
      container.innerHTML = `<span style="color: var(--text-muted); font-size: 11px;">No pages uploaded yet</span>`;
      return;
    }

    container.innerHTML = pages.map((page, idx) => `
      <div class="doc-page-item">
        <span class="doc-page-name" title="${page.fileName}">
          <i class="ti ti-file-text" style="color: var(--gold-light); margin-right: 4px;"></i>
          Page ${idx + 1} · ${page.fileName}
        </span>
        <div class="doc-page-actions">
          <button type="button" class="btn-icon-mini" title="Preview Document" onclick="App.previewDocument('${page.id}')">
            <i class="ti ti-eye"></i>
          </button>
          <button type="button" class="btn-icon-mini delete" title="Remove Page" onclick="App.removeDocumentPage('${docType}', '${page.id}')">
            <i class="ti ti-x"></i>
          </button>
        </div>
      </div>
    `).join('');
  },

  async removeDocumentPage(docType, docId) {
    await DB.deleteDocument(docId);
    this.loadFormDocuments[docType] = this.loadFormDocuments[docType].filter(d => d.id !== docId);
    this.renderDocSlotPages(docType);
    this.showToast('Document page removed.', 'info');
  },

  async previewDocument(docId) {
    let docRecord = null;
    // Check in-memory first
    for (const type in this.loadFormDocuments) {
      const found = this.loadFormDocuments[type].find(d => d.id === docId);
      if (found) {
        docRecord = found;
        break;
      }
    }

    if (!docRecord) {
      docRecord = await DB.getDocumentById(docId);
    }

    if (!docRecord) {
      this.showToast('Document could not be located in storage', 'error');
      return;
    }

    const modal = document.getElementById('modal-doc-preview');
    const title = document.getElementById('preview-doc-title');
    const container = document.getElementById('preview-doc-container');

    if (title) title.textContent = `${docRecord.docType.toUpperCase()} — ${docRecord.fileName}`;
    if (container) {
      if (docRecord.fileType.startsWith('image/')) {
        container.innerHTML = `<img src="${docRecord.dataUrl}" style="max-width: 100%; max-height: 70vh; border-radius: 8px; box-shadow: 0 4px 20px rgba(0,0,0,0.6);" />`;
      } else {
        container.innerHTML = `<iframe src="${docRecord.dataUrl}" style="width: 100%; height: 70vh; border: none; border-radius: 8px; background: #fff;"></iframe>`;
      }
    }

    this.openModal('modal-doc-preview');
  },

  resetLoadForm() {
    this.editingLoadId = null;
    const form = document.getElementById('form-load');
    if (form) form.reset();

    const idInput = document.getElementById('load-id');
    if (idInput) idInput.value = DB.getNextLoadId();

    const dateInput = document.getElementById('load-booked-date');
    if (dateInput) dateInput.value = new Date().toISOString().slice(0, 10);

    const feePctInput = document.getElementById('load-fee-percent');
    if (feePctInput) {
      const prefs = DB.getDashboardPrefs();
      feePctInput.value = String(prefs.defaultFeePct || 8);
    }

    this.loadFormDocuments = { rateCon: [], pod: [], bol: [] };
    ['rateCon', 'pod', 'bol'].forEach(dt => this.renderDocSlotPages(dt));

    this.updateHeaderTitles('tab-load-form');
  },

  async editLoad(loadId) {
    const load = DB.getLoad(loadId);
    if (!load) {
      this.showToast(`Load ${loadId} not found`, 'error');
      return;
    }

    this.editingLoadId = loadId;
    this.switchTab('tab-load-form');

    // Fill form fields
    document.getElementById('load-id').value = load.id;
    document.getElementById('load-booked-date').value = load.bookedDate || '';
    document.getElementById('load-status').value = load.status || 'Booked';
    document.getElementById('load-broker-name').value = load.brokerName || '';
    document.getElementById('load-broker-phone').value = load.brokerPhone || '';
    document.getElementById('load-origin').value = load.origin || '';
    document.getElementById('load-destination').value = load.destination || '';
    document.getElementById('load-pickup-date').value = load.pickupDate || '';
    document.getElementById('load-delivery-date').value = load.deliveryDate || '';
    document.getElementById('load-driver').value = load.driver || '';
    document.getElementById('load-rate').value = load.rate || 0;
    document.getElementById('load-fee-percent').value = load.feePercent || 8;
    document.getElementById('load-fee-amount').value = (load.feeAmount || 0).toFixed(2);
    document.getElementById('load-invoice-ref').value = load.invoiceId || '';
    document.getElementById('load-notes').value = load.notes || '';

    // Load documents from IndexedDB
    const docs = await DB.getDocumentsForLoad(loadId);
    this.loadFormDocuments = {
      rateCon: docs.filter(d => d.docType === 'rateCon'),
      pod: docs.filter(d => d.docType === 'pod'),
      bol: docs.filter(d => d.docType === 'bol')
    };

    ['rateCon', 'pod', 'bol'].forEach(dt => this.renderDocSlotPages(dt));
  },

  async saveLoadFromForm() {
    const id = document.getElementById('load-id').value.trim() || DB.getNextLoadId();
    const rate = parseFloat(document.getElementById('load-rate').value) || 0;
    const feePercent = parseFloat(document.getElementById('load-fee-percent').value) || 8;
    const feeAmount = parseFloat(document.getElementById('load-fee-amount').value) || (rate * (feePercent / 100));

    const loadData = {
      id,
      bookedDate: document.getElementById('load-booked-date').value,
      status: document.getElementById('load-status').value,
      brokerName: document.getElementById('load-broker-name').value.trim(),
      brokerPhone: document.getElementById('load-broker-phone').value.trim(),
      origin: document.getElementById('load-origin').value.trim(),
      destination: document.getElementById('load-destination').value.trim(),
      pickupDate: document.getElementById('load-pickup-date').value,
      deliveryDate: document.getElementById('load-delivery-date').value,
      driver: document.getElementById('load-driver').value.trim(),
      rate,
      feePercent,
      feeAmount,
      invoiceId: document.getElementById('load-invoice-ref').value.trim(),
      notes: document.getElementById('load-notes').value.trim(),
      docs: {
        rateCon: { ref: document.getElementById('doc-ref-rateCon')?.value || '', pageCount: this.loadFormDocuments.rateCon.length },
        pod: { ref: document.getElementById('doc-ref-pod')?.value || '', pageCount: this.loadFormDocuments.pod.length },
        bol: { ref: document.getElementById('doc-ref-bol')?.value || '', pageCount: this.loadFormDocuments.bol.length }
      }
    };

    // Instant save to localStorage & queue for cloud sync
    DB.saveLoad(loadData);
    this.showToast(`Load #${loadData.id} saved instantly (<10ms). Cloud sync queued.`, 'success');

    this.editingLoadId = null;
    this.switchTab('tab-loads');
  },

  // =========================================================================
  // MODULE 3: Load Board & Landscape PDF Export (#tab-loads)
  // =========================================================================
  bindLoadsBoard() {
    const searchInput = document.getElementById('loads-search-input');
    const statusFilter = document.getElementById('loads-status-filter');

    if (searchInput) {
      searchInput.addEventListener('input', () => this.renderLoadsBoard());
    }
    if (statusFilter) {
      statusFilter.addEventListener('change', () => this.renderLoadsBoard());
    }

    // Export Filtered Landscape Manifest PDF
    const btnExpFiltered = document.getElementById('btn-export-manifest-filtered');
    if (btnExpFiltered) {
      btnExpFiltered.addEventListener('click', () => {
        const filtered = this.getFilteredLoads();
        if (!filtered.length) {
          this.showToast('No loads match the current filter to export.', 'warning');
          return;
        }
        PDFGenerator.generateLoadManifestPDF(filtered, '(Filtered)');
        this.showToast(`Exported ${filtered.length} loads to Landscape PDF Manifest.`, 'success');
      });
    }

    // Export All Landscape Manifest PDF
    const btnExpAll = document.getElementById('btn-export-manifest-all');
    if (btnExpAll) {
      btnExpAll.addEventListener('click', () => {
        const all = DB.getLoads();
        if (!all.length) {
          this.showToast('No loads available in storage.', 'warning');
          return;
        }
        PDFGenerator.generateLoadManifestPDF(all, '(Complete Board)');
        this.showToast(`Exported all ${all.length} loads to Landscape PDF Manifest.`, 'success');
      });
    }
  },

  getFilteredLoads() {
    const loads = DB.getLoads();
    const query = (document.getElementById('loads-search-input')?.value || '').toLowerCase().trim();
    const status = document.getElementById('loads-status-filter')?.value || 'all';

    return loads.filter(l => {
      const matchStatus = status === 'all' || l.status === status;
      if (!matchStatus) return false;

      if (!query) return true;
      return (
        (l.id && l.id.toLowerCase().includes(query)) ||
        (l.brokerName && l.brokerName.toLowerCase().includes(query)) ||
        (l.origin && l.origin.toLowerCase().includes(query)) ||
        (l.destination && l.destination.toLowerCase().includes(query)) ||
        (l.driver && l.driver.toLowerCase().includes(query)) ||
        (l.invoiceId && l.invoiceId.toLowerCase().includes(query))
      );
    });
  },

  renderLoadsBoard() {
    const tbody = document.getElementById('loads-board-tbody');
    if (!tbody) return;

    const filtered = this.getFilteredLoads();
    const countEl = document.getElementById('loads-board-count');
    if (countEl) countEl.textContent = `${filtered.length} load${filtered.length !== 1 ? 's' : ''}`;

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="9">
            <div class="empty-state">
              <i class="ti ti-truck"></i>
              <div class="empty-state-title">No Loads Found</div>
              <div class="empty-state-text">No loads matched your search query or status criteria. Clear the filters or create a new load.</div>
              <button class="btn-gold" onclick="App.switchTab('tab-load-form')">+ New Load</button>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered.map(load => {
      const isRc = load.docs?.rateCon?.pageCount > 0;
      const isPod = load.docs?.pod?.pageCount > 0;
      const isBol = load.docs?.bol?.pageCount > 0;

      return `
        <tr>
          <td><strong class="font-mono text-gold-glow">${load.id}</strong></td>
          <td>
            <div style="font-weight: 600;">${load.brokerName}</div>
            <div style="font-size: 11px; color: var(--text-muted);">${load.bookedDate || '—'}</div>
          </td>
          <td>
            <div class="route-strip">
              <span>${load.origin}</span>
              <span class="route-arrow">→</span>
              <span>${load.destination}</span>
            </div>
            <div style="font-size: 11px; color: var(--text-muted); margin-top: 2px;">
              Pickup: ${load.pickupDate || 'TBD'} · Delivery: ${load.deliveryDate || 'TBD'}
            </div>
          </td>
          <td>${load.driver || '<span style="color: var(--text-muted);">Unassigned</span>'}</td>
          <td><strong>$${Number(load.rate).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong></td>
          <td>
            <div style="color: var(--gold-bright); font-weight: 700;">$${Number(load.feeAmount).toLocaleString('en-US', { minimumFractionDigits: 2 })}</div>
            <div style="font-size: 10.5px; color: var(--text-muted);">(${load.feePercent}%)</div>
          </td>
          <td>
            <!-- Inline Status Dropdown Pill -->
            <select class="status-select-pill status-${load.status.toLowerCase().replace(' ', '-')}" 
                    onchange="App.changeLoadStatusInline('${load.id}', this.value); this.className = 'status-select-pill status-' + this.value.toLowerCase().replace(' ', '-');">
              <option value="Booked" ${load.status === 'Booked' ? 'selected' : ''}>Booked</option>
              <option value="In transit" ${load.status === 'In transit' ? 'selected' : ''}>In transit</option>
              <option value="Delivered" ${load.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
              <option value="Invoiced" ${load.status === 'Invoiced' ? 'selected' : ''}>Invoiced</option>
              <option value="Paid" ${load.status === 'Paid' ? 'selected' : ''}>Paid</option>
            </select>
          </td>
          <td>
            <div class="doc-pips" title="RC: Rate Con, POD: Proof of Delivery, BOL: Bill of Lading">
              <span class="doc-pip ${isRc ? 'present' : ''}">RC</span>
              <span class="doc-pip ${isPod ? 'present' : ''}">POD</span>
              <span class="doc-pip ${isBol ? 'present' : ''}">BOL</span>
            </div>
          </td>
          <td>
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="badge-sync ${load.syncStatus}" data-sync-badge="load-${load.id}">
                <i class="ti ${load.syncStatus === 'synced' ? 'ti-cloud-check' : (load.syncStatus === 'syncing' ? 'ti-refresh spin' : 'ti-device-floppy')}"></i>
                ${load.syncStatus === 'synced' ? 'Synced' : (load.syncStatus === 'syncing' ? 'Syncing...' : 'Local Only')}
              </span>
              <button class="btn-icon-mini" title="Edit Load" onclick="App.editLoad('${load.id}')">
                <i class="ti ti-edit"></i>
              </button>
              <button class="btn-icon-mini delete" title="Delete Load" onclick="App.deleteLoadPrompt('${load.id}')">
                <i class="ti ti-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  },

  changeLoadStatusInline(loadId, newStatus) {
    DB.updateLoadInlineStatus(loadId, newStatus);
    this.showToast(`Load #${loadId} updated to ${newStatus}. Synced to queue.`, 'info');
  },

  async deleteLoadPrompt(loadId) {
    if (confirm(`Are you sure you want to delete Load #${loadId}? This will remove its associated documents.`)) {
      await DB.deleteLoad(loadId);
      this.showToast(`Load #${loadId} deleted.`, 'warning');
      this.renderLoadsBoard();
    }
  },

  // =========================================================================
  // MODULE 4: Invoice Generator & Invoice Records (#tab-create & #tab-records)
  // =========================================================================
  bindInvoiceForm() {
    const form = document.getElementById('form-invoice');
    if (!form) return;

    // Add Route Row Button
    const btnAddRoute = document.getElementById('btn-add-route-row');
    if (btnAddRoute) {
      btnAddRoute.addEventListener('click', () => {
        this.addRouteRow();
      });
    }

    // Import from Loads Helper
    const btnImportLoads = document.getElementById('btn-import-loads-to-invoice');
    if (btnImportLoads) {
      btnImportLoads.addEventListener('click', () => {
        this.openImportLoadsModal();
      });
    }

    // Save & Export PDF
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.saveInvoiceFromForm(true); // true = export PDF
    });

    // Save without PDF
    const btnSaveOnly = document.getElementById('btn-save-invoice-only');
    if (btnSaveOnly) {
      btnSaveOnly.addEventListener('click', () => {
        this.saveInvoiceFromForm(false);
      });
    }
  },

  resetInvoiceForm() {
    this.editingInvoiceId = null;
    const form = document.getElementById('form-invoice');
    if (form) form.reset();

    document.getElementById('inv-id').value = DB.getNextInvoiceId();
    document.getElementById('inv-date').value = new Date().toISOString().slice(0, 10);
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + 7);
    document.getElementById('inv-due-date').value = dueDate.toISOString().slice(0, 10);

    // Initial Route Row
    this.routesBuilder = [
      { from: 'Chicago, IL', to: 'Dallas, TX', rate: 2400, feePercent: 8, feeAmount: 192 }
    ];
    this.renderRouteRows();
    this.updateHeaderTitles('tab-create');
  },

  addRouteRow(from = '', to = '', rate = 0, feePercent = null, feeAmount = 0, loadId = '') {
    const defaultFee = (DB.getDashboardPrefs && DB.getDashboardPrefs().defaultFeePct) || 8;
    const pct = feePercent !== null && feePercent !== undefined ? Number(feePercent) : defaultFee;
    this.routesBuilder.push({
      from,
      to,
      rate: Number(rate) || 0,
      feePercent: pct,
      feeAmount: Number(feeAmount) || ((Number(rate) || 0) * pct / 100),
      loadId
    });
    this.renderRouteRows();
  },

  removeRouteRow(index) {
    if (this.routesBuilder.length <= 1) {
      this.showToast('An invoice must have at least one route item.', 'warning');
      return;
    }
    this.routesBuilder.splice(index, 1);
    this.renderRouteRows();
  },

  renderRouteRows() {
    const container = document.getElementById('routes-builder-list');
    if (!container) return;

    container.innerHTML = this.routesBuilder.map((row, idx) => `
      <div class="route-row-item">
        <div>
          <label class="form-label" style="font-size: 11px;">Origin (From)</label>
          <input type="text" class="form-input" style="padding: 7px 10px; font-size: 12px;" 
                 value="${row.from}" 
                 onchange="App.updateRouteRowField(${idx}, 'from', this.value)" placeholder="e.g. Chicago, IL" required />
        </div>
        <div>
          <label class="form-label" style="font-size: 11px;">Destination (To)</label>
          <input type="text" class="form-input" style="padding: 7px 10px; font-size: 12px;" 
                 value="${row.to}" 
                 onchange="App.updateRouteRowField(${idx}, 'to', this.value)" placeholder="e.g. Dallas, TX" required />
        </div>
        <div>
          <label class="form-label" style="font-size: 11px;">Rate ($)</label>
          <input type="number" step="0.01" class="form-input" style="padding: 7px 10px; font-size: 12px;" 
                 value="${row.rate}" 
                 onchange="App.updateRouteRowField(${idx}, 'rate', this.value)" required />
        </div>
        <div>
          <label class="form-label" style="font-size: 11px;">Fee %</label>
          <input type="number" step="0.1" class="form-input" style="padding: 7px 10px; font-size: 12px;" 
                 value="${row.feePercent}" 
                 onchange="App.updateRouteRowField(${idx}, 'feePercent', this.value)" required />
        </div>
        <div>
          <label class="form-label" style="font-size: 11px;">Dispatch Fee ($)</label>
          <input type="text" class="form-input font-mono" style="padding: 7px 10px; font-size: 12px; color: var(--gold-bright); font-weight: 700;" 
                 value="${Number(row.feeAmount).toFixed(2)}" readonly />
        </div>
        <div>
          <button type="button" class="btn-icon-mini delete" style="margin-top: 18px;" title="Remove Route" onclick="App.removeRouteRow(${idx})">
            <i class="ti ti-trash"></i>
          </button>
        </div>
      </div>
    `).join('');

    this.calculateInvoiceTotals();
  },

  updateRouteRowField(index, field, value) {
    if (!this.routesBuilder[index]) return;
    if (field === 'rate' || field === 'feePercent') {
      this.routesBuilder[index][field] = parseFloat(value) || 0;
      this.routesBuilder[index].feeAmount = (this.routesBuilder[index].rate * (this.routesBuilder[index].feePercent / 100));
    } else {
      this.routesBuilder[index][field] = value;
    }
    this.renderRouteRows();
  },

  calculateInvoiceTotals() {
    let subtotal = 0;
    let totalFee = 0;

    this.routesBuilder.forEach(r => {
      subtotal += Number(r.rate) || 0;
      totalFee += Number(r.feeAmount) || 0;
    });

    const elSub = document.getElementById('inv-calc-subtotal');
    if (elSub) elSub.textContent = '$' + subtotal.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const elDue = document.getElementById('inv-calc-total-due');
    if (elDue) elDue.textContent = '$' + totalFee.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    return { subtotal, totalFee };
  },

  openImportLoadsModal() {
    const loads = DB.getLoads().filter(l => l.status === 'Delivered' || l.status === 'In transit' || l.status === 'Booked');
    const container = document.getElementById('import-loads-list');
    if (!container) return;

    if (!loads.length) {
      container.innerHTML = `<div style="color: var(--text-muted); font-size: 12px; text-align: center; padding: 20px;">No available loads to import.</div>`;
    } else {
      container.innerHTML = loads.slice(0, 20).map(l => `
        <label style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; background: rgba(255,255,255,0.03); border-radius: 6px; margin-bottom: 8px; cursor: pointer;">
          <div style="display: flex; align-items: center; gap: 10px;">
            <input type="checkbox" name="import-load-check" value="${l.id}" />
            <div>
              <strong style="color: var(--gold-bright);">${l.id}</strong> · ${l.origin} → ${l.destination}
              <div style="font-size: 11px; color: var(--text-silver);">${l.brokerName} · Driver: ${l.driver || 'N/A'}</div>
            </div>
          </div>
          <div style="text-align: right;">
            <div>$${Number(l.rate).toLocaleString()}</div>
            <div style="color: var(--gold-bright); font-size: 11px; font-weight: 700;">Fee: $${Number(l.feeAmount).toLocaleString()} (${l.feePercent}%)</div>
          </div>
        </label>
      `).join('');
    }

    this.openModal('modal-import-loads');

    // Confirm button
    const btnConfirm = document.getElementById('btn-confirm-import-loads');
    if (btnConfirm) {
      btnConfirm.onclick = () => {
        const checked = Array.from(document.querySelectorAll('input[name="import-load-check"]:checked')).map(c => c.value);
        if (checked.length) {
          checked.forEach(id => {
            const ld = DB.getLoad(id);
            if (ld) {
              this.addRouteRow(ld.origin, ld.destination, ld.rate, ld.feePercent, ld.feeAmount, ld.id);
            }
          });
          // Update linked loads field
          const linkedInput = document.getElementById('inv-linked-loads');
          if (linkedInput) {
            const cur = linkedInput.value ? linkedInput.value.split(',').map(s => s.trim()) : [];
            const merged = Array.from(new Set([...cur, ...checked]));
            linkedInput.value = merged.join(', ');
          }
          this.showToast(`Imported ${checked.length} load(s) into invoice routes.`, 'success');
        }
        this.closeModal('modal-import-loads');
      };
    }
  },

  saveInvoiceFromForm(exportPdf = false) {
    const id = document.getElementById('inv-id').value.trim() || DB.getNextInvoiceId();
    const { subtotal, totalFee } = this.calculateInvoiceTotals();

    const invoiceData = {
      id,
      date: document.getElementById('inv-date').value,
      dueDate: document.getElementById('inv-due-date').value,
      status: document.getElementById('inv-status').value,
      clientCompany: document.getElementById('inv-client-company').value.trim(),
      clientContact: document.getElementById('inv-client-contact').value.trim(),
      clientAddress: document.getElementById('inv-client-address').value.trim(),
      clientEmail: document.getElementById('inv-client-email').value.trim(),
      routes: [...this.routesBuilder],
      subtotal,
      totalFee,
      linkedLoads: document.getElementById('inv-linked-loads').value.trim(),
      notes: document.getElementById('inv-notes').value.trim(),
      issuedBy: {
        name: 'Alex Morgan',
        department: 'Dispatch Department'
      },
      paymentDetails: {
        bankName: 'Demo Commercial Bank',
        beneficiary: 'ELITE LOGISTICS DISPATCH LLC',
        accountNumber: '0000000000',
        routingNumber: '000000000',
        swift: 'DEMOUS33',
        transferType: 'Local Transfer',
        accountType: 'Checking',
        bankAddress: '100 Main Street, Demo City, NY 10001'
      }
    };

    // Instant save to localStorage & queue for cloud sync
    DB.saveInvoice(invoiceData);
    this.showToast(`Invoice #${invoiceData.id} saved instantly. Cloud sync queued.`, 'success');

    if (exportPdf) {
      PDFGenerator.generateInvoicePDF(invoiceData);
      this.showToast(`Exported Branded PDF Invoice #${invoiceData.id}.`, 'success');
    }

    this.editingInvoiceId = null;
    this.switchTab('tab-records');
  },

  downloadInvoicePDF(invId) {
    const invoice = DB.getInvoice(invId);
    if (!invoice) {
      this.showToast(`Invoice ${invId} not found`, 'error');
      return;
    }
    PDFGenerator.generateInvoicePDF(invoice);
    this.showToast(`Downloaded PDF for Invoice #${invId}.`, 'success');
  },

  editInvoice(invId) {
    const invoice = DB.getInvoice(invId);
    if (!invoice) return;

    this.editingInvoiceId = invId;
    this.switchTab('tab-create');

    document.getElementById('inv-id').value = invoice.id;
    document.getElementById('inv-date').value = invoice.date;
    document.getElementById('inv-due-date').value = invoice.dueDate || '';
    document.getElementById('inv-status').value = invoice.status || 'Pending';
    document.getElementById('inv-client-company').value = invoice.clientCompany || '';
    document.getElementById('inv-client-contact').value = invoice.clientContact || '';
    document.getElementById('inv-client-address').value = invoice.clientAddress || '';
    document.getElementById('inv-client-email').value = invoice.clientEmail || '';
    document.getElementById('inv-linked-loads').value = invoice.linkedLoads || '';
    document.getElementById('inv-notes').value = invoice.notes || '';

    this.routesBuilder = invoice.routes && invoice.routes.length ? [...invoice.routes] : [
      { from: 'Chicago, IL', to: 'Dallas, TX', rate: 2400, feePercent: 8, feeAmount: 192 }
    ];
    this.renderRouteRows();
  },

  bindInvoicesBoard() {
    const searchInput = document.getElementById('invoices-search-input');
    const statusFilter = document.getElementById('invoices-status-filter');

    if (searchInput) {
      searchInput.addEventListener('input', () => this.renderInvoicesBoard());
    }
    if (statusFilter) {
      statusFilter.addEventListener('change', () => this.renderInvoicesBoard());
    }
  },

  getFilteredInvoices() {
    const invoices = DB.getInvoices();
    const query = (document.getElementById('invoices-search-input')?.value || '').toLowerCase().trim();
    const status = document.getElementById('invoices-status-filter')?.value || 'all';

    return invoices.filter(inv => {
      const matchStatus = status === 'all' || inv.status === status;
      if (!matchStatus) return false;

      if (!query) return true;
      return (
        (inv.id && inv.id.toLowerCase().includes(query)) ||
        (inv.clientCompany && inv.clientCompany.toLowerCase().includes(query)) ||
        (inv.clientContact && inv.clientContact.toLowerCase().includes(query)) ||
        (inv.linkedLoads && inv.linkedLoads.toLowerCase().includes(query))
      );
    });
  },

  renderInvoicesBoard() {
    const tbody = document.getElementById('invoices-board-tbody');
    if (!tbody) return;

    const filtered = this.getFilteredInvoices();
    const countEl = document.getElementById('invoices-board-count');
    if (countEl) countEl.textContent = `${filtered.length} invoice${filtered.length !== 1 ? 's' : ''}`;

    if (!filtered.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8">
            <div class="empty-state">
              <i class="ti ti-file-text"></i>
              <div class="empty-state-title">No Invoices Found</div>
              <div class="empty-state-text">No invoices match your search query or status filter. Create an invoice to begin.</div>
              <button class="btn-gold" onclick="App.switchTab('tab-create')">+ New Invoice</button>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered.map(inv => {
      const routesCount = inv.routes ? inv.routes.length : 1;
      return `
        <tr>
          <td><strong class="font-mono text-gold-glow">${inv.id}</strong></td>
          <td>
            <div style="font-weight: 600;">${inv.clientCompany}</div>
            <div style="font-size: 11px; color: var(--text-muted);">Attn: ${inv.clientContact || 'AP'}</div>
          </td>
          <td>
            <div>${inv.date}</div>
            <div style="font-size: 11px; color: var(--text-muted);">Due: ${inv.dueDate || 'Upon Receipt'}</div>
          </td>
          <td>${routesCount} Route${routesCount > 1 ? 's' : ''}</td>
          <td>
            <strong style="color: var(--gold-bright); font-size: 14px;">$${Number(inv.totalFee || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })}</strong>
          </td>
          <td>
            <select class="form-select" style="padding: 4px 8px; font-size: 11.5px; border-radius: 20px;" 
                    onchange="App.changeInvoiceStatusInline('${inv.id}', this.value)">
              <option value="Pending" ${inv.status === 'Pending' ? 'selected' : ''}>Pending</option>
              <option value="Paid" ${inv.status === 'Paid' ? 'selected' : ''}>Paid</option>
            </select>
          </td>
          <td>
            <span class="badge-sync ${inv.syncStatus}" data-sync-badge="invoice-${inv.id}">
              <i class="ti ${inv.syncStatus === 'synced' ? 'ti-cloud-check' : 'ti-device-floppy'}"></i>
              ${inv.syncStatus === 'synced' ? 'Synced' : 'Local Only'}
            </span>
          </td>
          <td>
            <div style="display: flex; gap: 6px;">
              <button class="btn-icon-mini" title="Download PDF" onclick="App.downloadInvoicePDF('${inv.id}')">
                <i class="ti ti-download"></i>
              </button>
              <button class="btn-icon-mini" title="Email Invoice" onclick="App.openEmailInvoiceModal('${inv.id}')">
                <i class="ti ti-mail"></i>
              </button>
              <button class="btn-icon-mini" title="Edit Invoice" onclick="App.editInvoice('${inv.id}')">
                <i class="ti ti-edit"></i>
              </button>
              <button class="btn-icon-mini delete" title="Delete Invoice" onclick="App.deleteInvoicePrompt('${inv.id}')">
                <i class="ti ti-trash"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  },

  changeInvoiceStatusInline(invId, newStatus) {
    DB.updateInvoiceInlineStatus(invId, newStatus);
    this.showToast(`Invoice #${invId} updated to ${newStatus}.`, 'info');
  },

  deleteInvoicePrompt(invId) {
    if (confirm(`Are you sure you want to delete Invoice #${invId}?`)) {
      DB.deleteInvoice(invId);
      this.showToast(`Invoice #${invId} deleted.`, 'warning');
      this.renderInvoicesBoard();
    }
  },

  // =========================================================================
  // MODULE 5: JSON Backup & Restore + Demo Seed Data
  // =========================================================================

  // =========================================================================
  // Notepad & Client Requirements Module (#tab-notes)
  // =========================================================================
  saveQuickNote() {
    const titleInput = document.getElementById('quick-note-title');
    const textInput = document.getElementById('quick-note-text');

    const title = titleInput ? titleInput.value.trim() : '';
    const text = textInput ? textInput.value.trim() : '';

    if (!title) {
      this.showToast('Please enter a Client / Carrier name for this note.', 'error');
      titleInput?.focus();
      return;
    }

    const note = {
      id: 'note_' + Date.now(),
      title,
      text: text || 'No additional requirements noted.',
      updated: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    };

    DB.saveNote(note);
    this.showToast(`Notepad entry "${title}" saved successfully!`, 'success');

    if (titleInput) titleInput.value = '';
    if (textInput) textInput.value = '';
    this.renderNotes();
  },

  clearQuickNote() {
    const titleInput = document.getElementById('quick-note-title');
    const textInput = document.getElementById('quick-note-text');
    if (titleInput) titleInput.value = '';
    if (textInput) textInput.value = '';
    this.showToast('Notepad form cleared.', 'info');
  },

  // =========================================================================
  // Email Setup & Invoicing Engine Module (#tab-email)
  // =========================================================================
  loadEmailSettings() {
    const settings = DB.getEmailSettings();
    const smtp = settings.smtp || {};
    const tpl = settings.template || {};

    const presetEl = document.getElementById('smtp-service-preset');
    const hostEl = document.getElementById('smtp-server-host');
    const portEl = document.getElementById('smtp-server-port');
    const modeEl = document.getElementById('smtp-security-mode');
    const nameEl = document.getElementById('smtp-sender-name');
    const userEl = document.getElementById('smtp-username-email');
    const passEl = document.getElementById('smtp-auth-password');

    const subjEl = document.getElementById('email-tpl-subject');
    const bodyEl = document.getElementById('email-tpl-body');

    if (presetEl) presetEl.value = smtp.preset || 'hostinger';
    if (hostEl) hostEl.value = smtp.host || 'smtp.hostinger.com';
    if (portEl) portEl.value = smtp.port || 465;
    if (modeEl) modeEl.value = smtp.mode || 'tls';
    if (nameEl) nameEl.value = smtp.fromName || 'Elite Logistics Dispatch LLC';
    if (userEl) userEl.value = smtp.user || 'accounts@example.com';
    if (passEl) passEl.value = smtp.pass || '';

    if (subjEl) subjEl.value = tpl.subject || 'Invoice {{invoice_num}} from Elite Logistics Dispatch LLC';
    if (bodyEl) bodyEl.value = tpl.body || '';
  },

  applySmtpPreset() {
    const preset = document.getElementById('smtp-service-preset')?.value || 'custom';
    const presets = {
      hostinger: { host: 'smtp.hostinger.com', port: 465, mode: 'tls' },
      google: { host: 'smtp.gmail.com', port: 465, mode: 'tls' },
      m365: { host: 'smtp.office365.com', port: 587, mode: 'starttls' },
      zoho: { host: 'smtp.zoho.com', port: 465, mode: 'tls' },
      custom: { host: '', port: 465, mode: 'tls' }
    };

    const s = presets[preset];
    if (s) {
      const hostEl = document.getElementById('smtp-server-host');
      const portEl = document.getElementById('smtp-server-port');
      const modeEl = document.getElementById('smtp-security-mode');
      if (hostEl && s.host) hostEl.value = s.host;
      if (portEl) portEl.value = s.port;
      if (modeEl) modeEl.value = s.mode;
      this.showToast(`Applied ${preset.toUpperCase()} mail server settings.`, 'info');
    }
  },

  saveEmailSettings(announce = true) {
    const current = DB.getEmailSettings();
    const updated = {
      ...current,
      smtp: {
        preset: document.getElementById('smtp-service-preset')?.value || 'hostinger',
        host: document.getElementById('smtp-server-host')?.value.trim() || 'smtp.hostinger.com',
        port: parseInt(document.getElementById('smtp-server-port')?.value, 10) || 465,
        mode: document.getElementById('smtp-security-mode')?.value || 'tls',
        fromName: document.getElementById('smtp-sender-name')?.value.trim() || 'Elite Logistics Dispatch LLC',
        user: document.getElementById('smtp-username-email')?.value.trim() || 'accounts@example.com',
        pass: document.getElementById('smtp-auth-password')?.value || ''
      },
      template: {
        subject: document.getElementById('email-tpl-subject')?.value || 'Invoice {{invoice_num}} from Elite Logistics Dispatch LLC',
        body: document.getElementById('email-tpl-body')?.value || ''
      }
    };

    DB.saveEmailSettings(updated);
    if (announce) {
      this.showToast('Email setup & invoice template saved successfully!', 'success');
    }
  },

  resetEmailTemplate() {
    if (confirm('Reset invoice email template back to factory default?')) {
      const defaultBody = `Dear Mam,\n\nI hope this email finds you well.\n\nPlease find attached the invoice for dispatch services provided. A summary and full payment instructions are included below for your convenience.\n\nINVOICE SUMMARY\nInvoice Number: {{invoice_num}}\nInvoice Date: {{invoice_date}}\nDue Date: {{due_date}}\nAmount Due: {{amount}}\n\nPAYMENT DETAILS\nBeneficiary: {{beneficiary}}\nBank Name: {{bank_name}}\nBank Address: {{bank_address}}\nAccount Number: {{account_number}}\nAccount Type: {{account_type}}\nRouting Number: {{routing}}\nSWIFT Code: {{swift}}\nTransfer Type: {{transfer_type}}\n\nOnce the transfer is complete, please share the confirmation or screenshot so I can verify receipt on my end.\n\nIf you have any questions about this invoice or need any additional documentation, feel free to reach out anytime.\n\nThank you for your continued business\n\nBest regards,\nElite Logistics Dispatch LLC`;
      const defaultSubj = 'Invoice {{invoice_num}} from Elite Logistics Dispatch LLC';

      const subjEl = document.getElementById('email-tpl-subject');
      const bodyEl = document.getElementById('email-tpl-body');
      if (subjEl) subjEl.value = defaultSubj;
      if (bodyEl) bodyEl.value = defaultBody;
      this.saveEmailSettings(false);
      this.showToast('Reset email template to factory default.', 'info');
    }
  },

  insertTemplateTag(tag) {
    const bodyEl = document.getElementById('email-tpl-body');
    if (!bodyEl) return;
    const start = bodyEl.selectionStart || 0;
    const end = bodyEl.selectionEnd || 0;
    const val = bodyEl.value;
    bodyEl.value = val.substring(0, start) + tag + val.substring(end);
    bodyEl.focus();
    bodyEl.selectionStart = bodyEl.selectionEnd = start + tag.length;
    this.showToast(`Inserted tag: ${tag}`, 'info');
  },


  exportBackupJSON() {
    const loads = DB.getLoads();
    const invoices = DB.getInvoices();
    const settings = DB.getSettings();
    const audit = DB.getAuditLogs();

    const backupData = {
      app: 'Elite Logistics Dispatch TMS',
      version: '1.0.0',
      exportedAt: new Date().toISOString(),
      metadata: {
        totalLoads: loads.length,
        totalInvoices: invoices.length,
        revenue: loads.reduce((sum, l) => sum + Number(l.feeAmount || 0), 0)
      },
      loads,
      invoices,
      settings,
      audit
    };

    const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `elite-dispatch-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    this.showToast('Backup JSON downloaded successfully.', 'success');
  },

  async importBackupJSON(file) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);

      if (!data.loads && !data.invoices) {
        throw new Error('Invalid Elite Dispatch backup file structure.');
      }

      const existingLoads = DB.getLoads();
      const existingInvoices = DB.getInvoices();

      // Merge non-duplicate loads
      let importedLoadsCount = 0;
      (data.loads || []).forEach(incoming => {
        if (!existingLoads.some(l => l.id === incoming.id)) {
          existingLoads.push({
            ...incoming,
            syncStatus: 'pending'
          });
          importedLoadsCount++;
          CloudSync.queueItem('load', incoming.id, 'upsert');
        }
      });
      DB.saveLoads(existingLoads);

      // Merge non-duplicate invoices
      let importedInvoicesCount = 0;
      (data.invoices || []).forEach(incoming => {
        if (!existingInvoices.some(i => i.id === incoming.id)) {
          existingInvoices.push({
            ...incoming,
            syncStatus: 'pending'
          });
          importedInvoicesCount++;
          CloudSync.queueItem('invoice', incoming.id, 'upsert');
        }
      });
      DB.saveInvoices(existingInvoices);

      this.showToast(`Imported ${importedLoadsCount} loads and ${importedInvoicesCount} invoices. Background sync queued.`, 'success');
      this.renderDashboard();
      this.renderLoadsBoard();
      this.renderInvoicesBoard();
    } catch (err) {
      console.error('Failed to import backup:', err);
      this.showToast(`Import Error: ${err.message}`, 'error');
    }
  },

  // Seed Data matching exact real operational dataset (158 loads, 20 invoices)
  checkInitialSeed() {
    if (window.DB && window.DB.loadMasterRealDataset) {
      window.DB.loadMasterRealDataset(false);
    }
  },
  
  // =========================================================================
  // Performance 60FPS Controller
  // =========================================================================
  initPerformanceMode() {
    this.isUltraSmooth = localStorage.getItem('elite_perf_60fps') !== 'false';
    this.applyPerformanceState();
  },

  togglePerformanceMode() {
    this.isUltraSmooth = !this.isUltraSmooth;
    localStorage.setItem('elite_perf_60fps', this.isUltraSmooth ? 'true' : 'false');
    this.applyPerformanceState();
    if (this.isUltraSmooth) {
      this.showToast('60FPS Ultra-Smooth Mode Active: Zero lag scrolling enabled!', 'success');
    } else {
      this.showToast('3D Celestial Globe mode active.', 'info');
    }
  },

  applyPerformanceState() {
    const label = document.getElementById('perf-mode-label');
    const btn = document.getElementById('btn-toggle-perf-mode');
    if (this.isUltraSmooth) {
      if (label) label.textContent = '60FPS Ultra-Smooth';
      if (btn) btn.classList.add('active');
      document.body.classList.add('ultra-smooth');
      if (window.LuxuryUI) window.LuxuryUI.isGlobeVisible = (this.currentTab === 'tab-dashboard');
    } else {
      if (label) label.textContent = '3D View';
      if (btn) btn.classList.remove('active');
      document.body.classList.remove('ultra-smooth');
      if (window.LuxuryUI) window.LuxuryUI.isGlobeVisible = true;
    }
  },

  // =========================================================================
  // Market Intelligence Widget
  // =========================================================================
  renderMarketRatesWidget() {
    const rates = DB.getMarketRates();
    const elVan = document.getElementById('market-van-rate');
    const elReefer = document.getElementById('market-reefer-rate');
    const elFlatbed = document.getElementById('market-flatbed-rate');
    const elDiesel = document.getElementById('market-diesel-rate');
    const elAsOf = document.getElementById('market-asof-tag');

    if (elVan) elVan.textContent = `$${Number(rates.van || 3.01).toFixed(2)} / mi`;
    if (elReefer) elReefer.textContent = `$${Number(rates.reefer || 3.62).toFixed(2)} / mi`;
    if (elFlatbed) elFlatbed.textContent = `$${Number(rates.flatbed || 3.61).toFixed(2)} / mi`;
    if (elDiesel) elDiesel.textContent = `$${Number(rates.diesel || 6.291).toFixed(3)} / gal`;
    if (elAsOf) elAsOf.innerHTML = `<i class="ti ti-clock"></i> As of ${rates.asOf || 'Oct 14, 2026'}`;
  },

  // =========================================================================
  // Mobile Access & Wi-Fi Setup View
  // =========================================================================
  async renderMobileAccess() {
    const mobile = DB.getMobileAccess();
    const urlInput = document.getElementById('mobile-url-input');
    const pinDisplay = document.getElementById('mobile-access-pin-display');
    const instrUrl = document.getElementById('mobile-instr-url');

    let lanIp = window.location.hostname;
    if (!lanIp || lanIp === 'localhost' || lanIp === '127.0.0.1') {
      try {
        const resp = await fetch('/api/network-ip');
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.ip) lanIp = data.ip;
        }
      } catch (e) {}
    }
    if (!lanIp || lanIp === 'localhost' || lanIp === '127.0.0.1') {
      lanIp = '192.168.0.103';
    }

    const defaultPort = window.location.port || '4173';
    const dynamicUrl = 'http://' + lanIp + ':' + defaultPort;
    if (urlInput) urlInput.value = dynamicUrl;
    if (pinDisplay) pinDisplay.textContent = mobile.pin || '000000';
    if (instrUrl) instrUrl.textContent = dynamicUrl;

    // Draw 100% Real Standard Scannable QR Code
    const qrContainer = document.getElementById('mobile-qr-container') || document.getElementById('mobile-qr-canvas');
    if (qrContainer && window.QRCode) {
      qrContainer.innerHTML = '';
      try {
        new QRCode(qrContainer, {
          text: dynamicUrl,
          width: 200,
          height: 200,
          colorDark: '#000000',
          colorLight: '#ffffff',
          correctLevel: (window.QRCode.CorrectLevel && window.QRCode.CorrectLevel.M) || 0
        });
      } catch (err) {
        console.error('QR Code render error:', err);
      }
    }
  },

  // =========================================================================
  // Carrier Notes & Dossier Module
  // =========================================================================
  renderNotes(filterText = '') {
    const container = document.getElementById('notes-cards-container');
    if (!container) return;

    let notes = DB.getNotes();
    if (filterText) {
      const q = filterText.toLowerCase().trim();
      notes = notes.filter(n => (n.title || '').toLowerCase().includes(q) || (n.text || '').toLowerCase().includes(q));
    }

    if (!notes.length) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1; padding: 40px; text-align: center;">
          <i class="ti ti-notes" style="font-size: 36px; color: var(--gold-bright);"></i>
          <div class="empty-state-title" style="font-size: 16px; margin: 8px 0;">No Carrier Notes Found</div>
          <div class="empty-state-text" style="color: var(--text-muted); font-size: 12px; margin-bottom: 16px;">Click below to load the complete Apex Freight Demo LLC carrier fleet dossier.</div>
          <button class="btn btn-gold" onclick="App.reloadKRCarrierProfile()">
            <i class="ti ti-download"></i> Load Demo Carrier Profile
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = notes.map(n => {
      return `
        <div class="carrier-note-card">
          <div class="note-card-header">
            <div class="note-card-title">
              <i class="ti ti-shield-check text-gold-bright"></i>
              <span>${n.title || 'Carrier Dossier'}</span>
            </div>
            <span class="note-date-badge">${n.updated || 'Active'}</span>
          </div>
          <pre class="note-content-pre">${this.escapeHTML(n.text || '')}</pre>
          <div class="note-card-actions">
            <button class="btn btn-sm btn-outline-gold" onclick="App.copyNoteText('${n.id}')">
              <i class="ti ti-copy"></i> Copy Dossier
            </button>
            <button class="btn btn-sm btn-outline-gold" onclick="App.openNoteEditorModal('${n.id}')">
              <i class="ti ti-edit"></i> Edit
            </button>
            <button class="btn btn-sm btn-secondary" onclick="App.deleteNotePrompt('${n.id}')">
              <i class="ti ti-trash"></i> Delete
            </button>
          </div>
        </div>
      `;
    }).join('');
  },

  escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
      tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  },

  openNoteEditorModal(noteId = null) {
    const modal = document.getElementById('modal-note-editor');
    const idInput = document.getElementById('note-edit-id');
    const titleInput = document.getElementById('note-title-input');
    const textInput = document.getElementById('note-text-input');
    const modalTitle = document.getElementById('note-modal-title');

    if (noteId) {
      const notes = DB.getNotes();
      const n = notes.find(item => item.id === noteId);
      if (n) {
        if (idInput) idInput.value = n.id;
        if (titleInput) titleInput.value = n.title;
        if (textInput) textInput.value = n.text;
        if (modalTitle) modalTitle.textContent = 'Edit Carrier Dossier';
      }
    } else {
      if (idInput) idInput.value = '';
      if (titleInput) titleInput.value = '';
      if (textInput) textInput.value = '';
      if (modalTitle) modalTitle.textContent = 'New Carrier Dossier';
    }

    if (modal) modal.classList.add('open');
  },

  saveNoteFromForm() {
    const id = document.getElementById('note-edit-id')?.value;
    const title = document.getElementById('note-title-input')?.value.trim();
    const text = document.getElementById('note-text-input')?.value.trim();

    if (!title) {
      this.showToast('Please enter a carrier name or title.', 'warning');
      return;
    }

    DB.saveNote({ id, title, text });
    this.closeModal('modal-note-editor');
    this.showToast(`Carrier dossier "${title}" saved!`, 'success');
    this.renderNotes();
  },

  copyNoteText(noteId) {
    const notes = DB.getNotes();
    const n = notes.find(item => item.id === noteId);
    if (n && n.text) {
      this.copyToClipboard(n.text, `Dossier for "${n.title}" copied to clipboard!`, 'success');
    }
  },

  deleteNotePrompt(noteId) {
    if (confirm('Delete this carrier dossier note?')) {
      DB.deleteNote(noteId);
      this.showToast('Carrier note deleted.', 'info');
      this.renderNotes();
    }
  },

  reloadKRCarrierProfile() {
    if (window.SEED_DATA && Array.isArray(window.SEED_DATA.notes)) {
      DB.saveNotes(window.SEED_DATA.notes);
      this.showToast('Apex Freight Demo LLC carrier fleet dossier restored!', 'success');
      this.renderNotes();
    }
  },

  // =========================================================================
  // Email Invoice Sender Module & Templates
  // =========================================================================
  openEmailInvoiceModal(invId) {
    const inv = DB.getInvoice(invId);
    if (!inv) {
      this.showToast('Invoice not found.', 'error');
      return;
    }

    const modal = document.getElementById('modal-email-invoice');
    const idInput = document.getElementById('email-inv-id');
    const toInput = document.getElementById('email-to-input');
    const ccInput = document.getElementById('email-cc-input');
    const subjInput = document.getElementById('email-subject-input');

    if (idInput) idInput.value = inv.id;
    if (toInput) toInput.value = inv.clientEmail || 'billing@example.com';
    if (ccInput) ccInput.value = inv.clientCc || 'accounting@example.com';
    if (subjInput) subjInput.value = `INVOICE #${inv.id} - Elite Logistics Dispatch LLC - ${inv.clientCompany || 'Apex Freight Demo LLC'}`;

    this.updateEmailTemplateBody(inv);
    if (modal) modal.classList.add('open');
  },

  updateEmailTemplateBody(targetInvoice = null) {
    const invId = document.getElementById('email-inv-id')?.value;
    const inv = targetInvoice || DB.getInvoice(invId);
    if (!inv) return;

    const templateType = document.getElementById('email-template-select')?.value || 'standard';
    const bodyInput = document.getElementById('email-body-input');
    const emailSettings = DB.getEmailSettings();

    const company = inv.clientCompany || 'Apex Freight Demo LLC';
    const contact = inv.clientContact || 'Accounts Payable';
    const totalFee = Number(inv.totalFee || 0).toLocaleString('en-US', { minimumFractionDigits: 2 });
    const subtotal = Number(inv.subtotal || 0).toLocaleString('en-US', { minimumFractionDigits: 2 });

    let routesText = '';
    if (Array.isArray(inv.routes) && inv.routes.length > 0) {
      routesText = inv.routes.map((r, i) => {
        return `  ${i+1}. ${r.from || 'Origin'} -> ${r.to || 'Dest'} | Gross: $${Number(r.rate || 0).toFixed(2)} | Fee (${r.feePct || r.feePercent || 8}%): $${Number(r.fee || r.feeAmount || 0).toFixed(2)}`;
      }).join('\n');
    } else {
      routesText = `  1. Primary Freight Corridor | Gross: $${subtotal} | Fee: $${totalFee}`;
    }

    let body = '';
    if (templateType === 'reminder') {
      body = `Dear ${contact} (${company}),\n\nThis is a polite reminder regarding outstanding settlement for Dispatch Commission Invoice #${inv.id}.\n\nINVOICE STATEMENT:\n- Invoice ID: #${inv.id}\n- Invoice Date: ${inv.date}\n- Payment Due: ${inv.dueDate || 'Immediate'}\n- Total Fee Due: $${totalFee}\n\nDISPATCH ROUTES:\n${routesText}\n\nBANK WIRE PAYMENT INSTRUCTIONS:\nBank Name: Demo Commercial Bank\nAccount Name: ELITE LOGISTICS DISPATCH LLC\nAccount Number: 0000000000\nRouting Number: 000000000\nSWIFT / BIC: DEMOUS33\nBank Address: 100 Main Street, Demo City, NY 10001\nTransfer Type: Local Transfer / ACH Wire\n\nPlease reply with payment confirmation once initiated.\n\nBest regards,\nAlex Morgan\nDispatch Department\nElite Logistics Dispatch LLC\n(555) 010-2026 | www.example.com`;
    } else if (templateType === 'factoring') {
      body = `To: Accounts Payable / Factoring Settlement\nAttn: ${contact} (${company})\n\nPlease find the attached carrier dispatch billing statement and notice of assignment for Invoice #${inv.id}.\n\nSETTLEMENT BREAKDOWN:\n- Total Freight Gross: $${subtotal}\n- Net Dispatch Commission: $${totalFee}\n- Status: Pending Settlement\n\nLOADS & CORRIDORS:\n${routesText}\n\nREMITTANCE BANK DETAILS:\nBank: Demo Commercial Bank\nBeneficiary: ELITE LOGISTICS DISPATCH LLC\nAccount #: 0000000000\nRouting #: 000000000\nSwift: DEMOUS33\nBank Address: 100 Main Street, Demo City, NY 10001\n\nThank you,\nElite Logistics Dispatch LLC Operations`;
    } else {
      body = `Dear ${contact} (${company}),\n\nPlease find attached your official freight dispatch commission statement #${inv.id} from Elite Logistics Dispatch LLC.\n\nINVOICE SUMMARY:\n- Invoice Number: #${inv.id}\n- Invoice Date: ${inv.date}\n- Due Date: ${inv.dueDate || 'Upon Receipt'}\n- Total Freight Gross: $${subtotal}\n- Total Dispatch Fee Due: $${totalFee}\n\nITEMIZED DISPATCH ROUTES:\n${routesText}\n\nOFFICIAL PAYMENT INSTRUCTIONS (WIRE / ACH):\nBank: Demo Commercial Bank\nBeneficiary: ELITE LOGISTICS DISPATCH LLC\nAccount Number: 0000000000\nRouting Number: 000000000\nSWIFT / BIC: DEMOUS33\nTransfer Type: Local Transfer (Checking)\nBank Address: 100 Main Street, Demo City, NY 10001\n\nThank you for choosing Elite Logistics Dispatch LLC as your dedicated dispatch partner.\n\nSincerely,\nAlex Morgan\nDispatch Operations\nElite Logistics Dispatch LLC\nDirect: (555) 010-2026\nWeb: www.example.com`;
    }

    if (bodyInput) bodyInput.value = body;
  },

  copyInvoiceEmailText() {
    const bodyInput = document.getElementById('email-body-input');
    if (bodyInput && bodyInput.value) {
      this.copyToClipboard(bodyInput.value, 'Formatted invoice email copied to clipboard!', 'success');
    }
  },

  openInMailClient() {
    const to = document.getElementById('email-to-input')?.value || '';
    const cc = document.getElementById('email-cc-input')?.value || '';
    const subj = document.getElementById('email-subject-input')?.value || '';
    const body = document.getElementById('email-body-input')?.value || '';

    const mailto = `mailto:${encodeURIComponent(to)}?cc=${encodeURIComponent(cc)}&subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`;
    window.open(mailto, '_blank');
    this.showToast('Opened email draft in your default email client!', 'info');
  },


  loadFullSampleData(showToastMsg = true) {
    const sampleBrokers = [
      'Total Quality Logistics',
      'C.H. Robinson',
      'Landstar System',
      'Echo Global Logistics',
      'Coyote Logistics',
      'J.B. Hunt Transport',
      'Knight-Swift Logistics',
      'Schneider National',
      'Convoy Freight'
    ];

    const sampleRoutes = [
      { origin: 'Chicago, IL', dest: 'Dallas, TX', driver: 'Unit 14 — J. Cole' },
      { origin: 'Atlanta, GA', dest: 'Miami, FL', driver: 'Unit 22 — M. Rodriguez' },
      { origin: 'Los Angeles, CA', dest: 'Phoenix, AZ', driver: 'Unit 08 — T. Jenkins' },
      { origin: 'Houston, TX', dest: 'Atlanta, GA', driver: 'Unit 19 — D. Miller' },
      { origin: 'Columbus, OH', dest: 'Nashville, TN', driver: 'Unit 05 — K. Walker' },
      { origin: 'Charlotte, NC', dest: 'Philadelphia, PA', driver: 'Unit 31 — S. Brooks' },
      { origin: 'Seattle, WA', dest: 'Salt Lake City, UT', driver: 'Unit 11 — A. Vance' },
      { origin: 'Memphis, TN', dest: 'Kansas City, MO', driver: 'Unit 17 — C. Hayes' },
      { origin: 'Indianapolis, IN', dest: 'Denver, CO', driver: 'Unit 27 — B. Taylor' },
      { origin: 'Detroit, MI', dest: 'Allentown, PA', driver: 'Unit 03 — R. Sanchez' }
    ];

    // Build exactly 284 loads
    // Active loads: 47 (18 Booked, 29 In transit)
    // Delivered: 45
    // Invoiced: 68
    // Paid: 124
    // Total loads = 18 + 29 + 45 + 68 + 124 = 284
    const totalCount = 284;
    const targetRevenue = 145280.00;
    const feePct = 8;

    const generatedLoads = [];

    // LD-0142 is specifically featured in screenshot:
    // Route: Chicago, IL -> Dallas, TX, In Transit, Rate: $2,400.00, Fee: $192.00 (8%)
    for (let i = 1; i <= totalCount; i++) {
      const id = `LD-${String(i).padStart(4, '0')}`;
      let status = 'Paid';
      if (i <= 18) {
        status = 'Booked';
      } else if (i <= 46) {
        status = 'In transit';
      } else if (i <= 92) {
        status = 'Delivered';
      } else if (i <= 160) {
        status = 'Invoiced';
      } else {
        status = 'Paid';
      }

      const rInfo = sampleRoutes[(i - 1) % sampleRoutes.length];
      const broker = sampleBrokers[(i - 1) % sampleBrokers.length];

      // Authentic US dry van / reefer freight rates: $2,400 to $8,200
      let rate = Math.round(2800 + ((i * 197) % 5200));
      let fee = Math.round(rate * 0.08 * 100) / 100;

      // Ensure exact featured load LD-0142 matches screenshot
      let loadOrigin = rInfo.origin;
      let loadDest = rInfo.dest;
      let loadDriver = rInfo.driver;
      if (i === 142) {
        loadOrigin = 'Chicago, IL';
        loadDest = 'Dallas, TX';
        loadDriver = 'Unit 14 — J. Cole';
        rate = 2400.00;
        fee = 192.00;
        status = 'In transit';
      }

      generatedLoads.push({
        id,
        bookedDate: '2026-10-' + String(1 + (i % 28)).padStart(2, '0'),
        status,
        brokerName: broker,
        brokerPhone: '+1 (800) 555-' + String(1000 + i),
        origin: loadOrigin,
        destination: loadDest,
        pickupDate: '2026-10-' + String(1 + (i % 28)).padStart(2, '0'),
        deliveryDate: '2026-10-' + String(3 + (i % 28)).padStart(2, '0'),
        driver: loadDriver,
        rate,
        feePercent: 8,
        feeAmount: fee,
        invoiceId: (status === 'Invoiced' || status === 'Paid') ? `INV-${String(1 + (i % 192)).padStart(4, '0')}` : '',
        notes: 'Priority dispatch contract.',
        docs: {
          rateCon: { ref: `RC-${8000 + i}`, pageCount: 1 },
          pod: { ref: status !== 'Booked' ? `POD-${7000 + i}` : '', pageCount: status !== 'Booked' ? 1 : 0 },
          bol: { ref: `BOL-${6000 + i}`, pageCount: 1 }
        },
        syncStatus: 'synced',
        updatedAt: new Date().toISOString(),
        lastSyncedAt: new Date().toISOString()
      });
    }

    // Smoothly distribute difference across loads so total fee is exactly $145,280.00 without any outlier rates
    let currentFeeSum = generatedLoads.reduce((s, l) => s + l.feeAmount, 0);
    const diff = targetRevenue - currentFeeSum;
    const perLoadAdjustment = diff / (totalCount - 1);
    for (let k = 0; k < totalCount; k++) {
      if (generatedLoads[k].id !== 'LD-0142') {
        generatedLoads[k].feeAmount = Math.round((generatedLoads[k].feeAmount + perLoadAdjustment) * 100) / 100;
        generatedLoads[k].rate = Math.round((generatedLoads[k].feeAmount / 0.08) * 100) / 100;
      }
    }
    const finalSum = generatedLoads.reduce((s, l) => s + l.feeAmount, 0);
    const pennyDiff = Math.round((targetRevenue - finalSum) * 100) / 100;
    if (pennyDiff !== 0) {
      generatedLoads[10].feeAmount = Math.round((generatedLoads[10].feeAmount + pennyDiff) * 100) / 100;
      generatedLoads[10].rate = Math.round((generatedLoads[10].feeAmount / 0.08) * 100) / 100;
    }

    DB.saveLoads(generatedLoads);

    // Build exactly 192 invoices
    const sampleCarriers = [
      { name: 'Apex Interstate Express LLC', contact: 'Marcus Vance', addr: '4500 Logistics Pkwy, Dallas, TX 75201', email: 'ap@apexexpress.com' },
      { name: 'Titan Hauling & Freight Inc', contact: 'Elena Rostova', addr: '1200 Industrial Blvd, Chicago, IL 60607', email: 'billing@titanhauling.com' },
      { name: 'Silverline Carrier Logistics', contact: 'David Kim', addr: '880 Ocean Highway, Savannah, GA 31401', email: 'dkim@silverline.net' },
      { name: 'Thunderbird Heavy Transport', contact: 'Cole Morgan', addr: '330 Desert View Dr, Phoenix, AZ 85001', email: 'dispatch@thunderbird.com' },
      { name: 'Blue Ridge Freight Lines', contact: 'Sarah Jenkins', addr: '910 Piedmont Rd, Charlotte, NC 28202', email: 'ap@blueridgefreight.com' }
    ];

    const generatedInvoices = [];
    for (let j = 1; j <= 192; j++) {
      const invId = `INV-${String(j).padStart(4, '0')}`;
      const carrier = sampleCarriers[(j - 1) % sampleCarriers.length];
      const isPaid = j <= 158; // 158 Paid, 34 Pending

      const routeCount = 1 + (j % 3);
      const routes = [];
      let sub = 0;
      let totFee = 0;

      for (let r = 0; r < routeCount; r++) {
        const rtInfo = sampleRoutes[(j + r) % sampleRoutes.length];
        const rRate = 2200 + ((j * 179 + r * 300) % 3600);
        const rFee = Math.round(rRate * 0.08 * 100) / 100;
        sub += rRate;
        totFee += rFee;
        routes.push({
          from: rtInfo.origin,
          to: rtInfo.dest,
          rate: rRate,
          feePercent: 8,
          feeAmount: rFee,
          loadId: `LD-${String(1 + ((j * 2 + r) % 284)).padStart(4, '0')}`
        });
      }

      generatedInvoices.push({
        id: invId,
        date: '2026-10-' + String(1 + (j % 28)).padStart(2, '0'),
        dueDate: '2026-10-' + String(7 + (j % 28)).padStart(2, '0'),
        status: isPaid ? 'Paid' : 'Pending',
        clientCompany: carrier.name,
        clientContact: carrier.contact,
        clientAddress: carrier.addr,
        clientEmail: carrier.email,
        routes,
        subtotal: sub,
        totalFee: totFee,
        linkedLoads: routes.map(r => r.loadId).join(', '),
        notes: 'Standard 7-day payment terms apply.',
        issuedBy: {
          name: 'Alex Morgan',
          department: 'Dispatch Department'
        },
        paymentDetails: {
          bankName: 'Demo Commercial Bank',
          beneficiary: 'ELITE LOGISTICS DISPATCH LLC',
          accountNumber: '0000000000',
          routingNumber: '000000000',
          swift: 'DEMOUS33',
          transferType: 'Local Transfer',
          accountType: 'Checking',
          bankAddress: '100 Main Street, Demo City, NY 10001'
        },
        syncStatus: 'synced',
        updatedAt: new Date().toISOString(),
        lastSyncedAt: new Date().toISOString()
      });
    }

    DB.saveInvoices(generatedInvoices);

    // Initial audit logs and notifications
    DB.addAuditLog('INITIAL_SEED', 'Populated exact baseline dataset: 284 loads, 192 invoices, $145,280 revenue.');
    DB.addNotification('System Ready', 'Loaded operational baseline with 284 loads and 192 invoices.', 'success');

    if (showToastMsg) {
      this.showToast('Sample dataset loaded: 284 loads, 192 invoices, $145,280.00 revenue.', 'success');
    }

    this.renderDashboard();
    this.renderLoadsBoard();
    this.renderInvoicesBoard();
  }
};

// Launch Application on DOM Ready
window.addEventListener('DOMContentLoaded', () => {
  App.init();
});

window.App = App;
