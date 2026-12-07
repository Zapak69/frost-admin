(function () {
  const LITE_API_URL = 'https://api.frostclient.eu/sheets';
  const ADMIN_API_URL = 'https://api.frostclient.eu/admin';
  const DISCORD_CLIENT_ID = '1512834635640475898';
  const DISCORD_REDIRECT_URI = 'https://admin.frostclient.eu';
  const TOKEN_KEY = 'frostAdminToken';
  const OAUTH_STATE_KEY = 'frostAdminOauthState';
  const APP_VERSION = '1';

  function loadToken() {
    try {
        return localStorage.getItem(TOKEN_KEY) || '';
    } catch (e) {
        return '';
    }
  }
  function saveToken(t) {
    try {
        localStorage.setItem(TOKEN_KEY, t);
    } catch (e) {}
  }
  function clearToken() {
    try {
        localStorage.removeItem(TOKEN_KEY);
    } catch (e) {}
  }

  function fetchJsonWithRetry(url, options, retries) {
    return fetch(url, options)
      .then(function (r) {
          return r.json();
      })
      .catch(function (err) {
        if (retries > 0) {
          return new Promise(function (resolve) {
              setTimeout(resolve, 1000);
          })
            .then(function () {
                return fetchJsonWithRetry(url, options, retries - 1);
            });
        }
        throw err;
      });
  }

  function callAdmin(action, params) {
    const token = loadToken();
    const body = Object.assign({ token: token, action: action }, params || {});
    return fetchJsonWithRetry(ADMIN_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }, 2).then(function (data) {
      if (data && data.ok === false && data.error === 'forbidden') {
        clearToken();
        showGate('gateForbidden');
      } else if (data && data.ok === false && data.error === 'insufficient_permission') {
        showToast("You don't have permission to do that.", 'error');
      }
      return data;
    }).catch(function (err) {
      showToast("Couldn't reach the server — check your connection and try again.", 'error');
      return { ok: false, error: 'network_error' };
    });
  }
  const toastStack = document.getElementById('toastStack');
  const MAX_VISIBLE_TOASTS = 3;
  function removeToastEl(el) {
    if (!el.parentNode) return;
    el.style.transition = 'opacity 0.3s ease';
    el.style.opacity = '0';
    setTimeout(function () {
        el.remove();
    }, 300);
  }
  function showToast(message, type) {
    while (toastStack.children.length >= MAX_VISIBLE_TOASTS) {
      toastStack.firstElementChild.remove();
    }
    const el = document.createElement('div');
    el.className = 'toast' + (type ? ' ' + type : '');
    el.textContent = message;
    toastStack.appendChild(el);
    setTimeout(function () {
        removeToastEl(el);
    }, 3500);
  }
  function setBtnLoading(btn, loading) {
    btn.disabled = loading;
    btn.classList.toggle('is-loading', loading);
  }
  const confirmModal = document.getElementById('confirmModal');
  const confirmTitle = document.getElementById('confirmTitle');
  const confirmText = document.getElementById('confirmText');
  const confirmReasonField = document.getElementById('confirmReasonField');
  const confirmReasonInput = document.getElementById('confirmReasonInput');
  const confirmOkBtn = document.getElementById('confirmOkBtn');
  const confirmCancelBtn = document.getElementById('confirmCancelBtn');
  let confirmResolve = null;
  let confirmAction = null;
  let confirmReasonRequired = false;

  function askConfirm(title, text, opts, action) {
    opts = opts || {};
    confirmTitle.textContent = title;
    confirmText.textContent = text;
    confirmReasonField.style.display = opts.reason ? '' : 'none';
    confirmReasonInput.value = '';
    confirmOkBtn.classList.toggle('btn-danger', opts.tone !== 'primary');
    confirmOkBtn.classList.toggle('btn-primary', opts.tone === 'primary');
    confirmOkBtn.querySelector('.btn-label').textContent = opts.okLabel || 'Confirm';
    confirmOkBtn.classList.remove('is-loading');
    confirmReasonRequired = !!opts.requireReason;
    confirmOkBtn.disabled = confirmReasonRequired;
    confirmCancelBtn.disabled = false;
    confirmAction = action || null;
    confirmModal.classList.add('active');
    return new Promise(function (resolve) {
        confirmResolve = resolve;
    });
  }
  confirmReasonInput.addEventListener('input', function () {
    if (confirmReasonRequired) confirmOkBtn.disabled = !confirmReasonInput.value.trim();
  });
  function closeConfirm(result, reason) {
    confirmModal.classList.remove('active');
    confirmOkBtn.classList.remove('is-loading');
    confirmOkBtn.disabled = false;
    confirmCancelBtn.disabled = false;
    confirmAction = null;
    if (confirmResolve) {
      confirmResolve(result ? { ok: true, reason: reason || '' } : { ok: false });
      confirmResolve = null;
    }
  }
  confirmOkBtn.addEventListener('click', function () {
    const reason = confirmReasonInput.value.trim();
    if (confirmAction) {
      confirmOkBtn.disabled = true;
      confirmCancelBtn.disabled = true;
      confirmOkBtn.classList.add('is-loading');
      Promise.resolve(confirmAction(reason)).then(function () {
          closeConfirm(true, reason);
      }, function () {
          closeConfirm(true, reason);
      });
      return;
    }
    closeConfirm(true, reason);
  });
  confirmCancelBtn.addEventListener('click', function () {
      closeConfirm(false);
  });
  confirmModal.addEventListener('click', function (e) {
      if (e.target === confirmModal && !confirmOkBtn.disabled) closeConfirm(false);
  });

  const notifPanel = document.getElementById('notifPanel');
  const notifBellBtn = document.getElementById('notifBellBtn');
  const notifList = document.getElementById('notifList');
  let notifPanelOpen = false;
  let notifCache = [];

  function setNotifUnread(count) {
    setBadge('notifBadge', count);
    document.getElementById('notifDot').style.display = count > 0 ? '' : 'none';
  }

  const VIEW_NOTIF_TYPES = {
    warns: ['warn'],
    excuses: ['excuse_decided', 'excuse_submitted'],
    scams: ['scam_report'],
    staffApps: ['staff_app_submitted'],
    partnerLogs: ['partner_signup_logged'],
    partnerRankup: ['partner_rankup_submitted'],
    reports: ['bug_report_submitted'],
    launcherBans: ['launcher_appeal_submitted'],
    partnerEmails: ['partner_email_submitted']
  };
  const NAV_DOT_IDS = {
    warns: 'navDotWarns', excuses: 'navDotExcuses', scams: 'navDotScams',
    staffApps: 'navDotStaffApps', partnerLogs: 'navDotPartnerLogs', partnerRankup: 'navDotPartnerRankup',
    reports: 'navDotReports', launcherBans: 'navDotLauncherBans'
  };
  function updateNavDots() {
    const unreadViews = new Set();
    notifCache.forEach(function (n) {
      if (n.read) return;
      for (const view in VIEW_NOTIF_TYPES) {
        if (VIEW_NOTIF_TYPES[view].indexOf(n.type) !== -1) unreadViews.add(view);
      }
    });
    Object.keys(NAV_DOT_IDS).forEach(function (view) {
      const el = document.getElementById(NAV_DOT_IDS[view]);
      if (el) el.style.display = unreadViews.has(view) ? '' : 'none';
    });
  }
  function markViewNotifsRead(view) {
    const types = VIEW_NOTIF_TYPES[view];
    if (!types) return;
    const hasUnread = notifCache.some(function (n) {
        return !n.read && types.indexOf(n.type) !== -1;
    });
    if (!hasUnread) return;
    notifCache.forEach(function (n) {
        if (types.indexOf(n.type) !== -1) n.read = true;
    });
    updateNavDots();
    setNotifUnread(notifCache.filter(function (n) {
        return !n.read;
    }).length);
    callAdmin('notifications.markRead', { types: types });
  }

  const NOTIF_ICON_WARN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>';
  const NOTIF_ICON_CLIPBOARD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>';
  const NOTIF_ICON_PENCIL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
  const NOTIF_ICON_ALERT_OCTAGON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><path d="M7.86 2h8.28L22 7.86v8.28L16.14 22H7.86L2 16.14V7.86Z"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>';
  const NOTIF_ICON_USER_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/></svg>';
  const NOTIF_ICON_USER_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6"/><path d="M22 11h-6"/></svg>';
  const NOTIF_ICON_BELL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
  const NOTIF_ICON_STAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="notif-icon-svg"><path d="m12 2 3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01Z"/></svg>';
  function notifTypeMeta(type) {
    if (type === 'warn') return { icon: NOTIF_ICON_WARN, title: 'New warning' };
    if (type === 'excuse_decided') return { icon: NOTIF_ICON_CLIPBOARD, title: 'Excuse update' };
    if (type === 'excuse_submitted') return { icon: NOTIF_ICON_PENCIL, title: 'New excuse' };
    if (type === 'scam_report') return { icon: NOTIF_ICON_ALERT_OCTAGON, title: 'New scam report' };
    if (type === 'staff_app_submitted') return { icon: NOTIF_ICON_USER_CHECK, title: 'New staff application' };
    if (type === 'bug_report_submitted') return { icon: NOTIF_ICON_ALERT_OCTAGON, title: 'New bug report' };
    if (type === 'launcher_appeal_submitted') return { icon: NOTIF_ICON_PENCIL, title: 'New ban appeal' };
    if (type === 'partner_signup_logged') return { icon: NOTIF_ICON_USER_PLUS, title: 'New Media partner signup' };
    if (type === 'new_review') return { icon: NOTIF_ICON_STAR, title: 'New review' };
    if (type === 'reputation_received') return { icon: NOTIF_ICON_STAR, title: 'New reputation' };
    if (type === 'partner_email_submitted') return { icon: NOTIF_ICON_PENCIL, title: 'New partner email' };
    if (type === 'test') return { icon: NOTIF_ICON_BELL, title: 'Test notification' };
    return { icon: NOTIF_ICON_BELL, title: 'Notification' };
  }

  function wireNotifSwipe(item) {
    const inner = item.querySelector('.notif-item-inner');
    const id = item.dataset.id;
    const THRESHOLD = 90;
    let startX = 0, currentX = 0, dragging = false;
    function removeItem() {
      inner.style.transition = 'transform 0.25s cubic-bezier(0.16,1,0.3,1)';
      item.classList.add('swiping');
      inner.style.transform = 'translateX(-110%)';
      item.style.overflow = 'hidden';
      item.style.maxHeight = item.offsetHeight + 'px';
      requestAnimationFrame(function () {
        item.style.transition = 'max-height 0.25s ease 0.1s, opacity 0.25s ease 0.1s';
        item.style.maxHeight = '0px';
        item.style.opacity = '0';
      });
      callAdmin('notifications.delete', { id: id });
      notifCache = notifCache.filter(function (n) {
          return n.id !== id;
      });
      updateNavDots();
      setNotifUnread(notifCache.filter(function (n) {
          return !n.read;
      }).length);
      setTimeout(function () {
        item.remove();
        if (!notifList.querySelector('.notif-item')) renderNotifList(notifCache);
      }, 450);
    }
    const closeBtn = item.querySelector('.notif-item-close');
    closeBtn.addEventListener('pointerdown', function (e) {
        e.stopPropagation();
    });
    closeBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      removeItem();
    });
    inner.addEventListener('pointerdown', function (e) {
      dragging = true;
      startX = e.clientX;
      inner.style.transition = 'none';
      inner.setPointerCapture(e.pointerId);
    });
    inner.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      currentX = Math.min(0, e.clientX - startX);
      item.classList.toggle('swiping', currentX < -4);
      inner.style.transform = 'translateX(' + currentX + 'px)';
    });
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      inner.style.transition = 'transform 0.25s cubic-bezier(0.16,1,0.3,1)';
      if (currentX < -THRESHOLD) {
        removeItem();
      } else {
        inner.style.transform = 'translateX(0)';
        setTimeout(function () {
            item.classList.remove('swiping');
        }, 250);
      }
      currentX = 0;
    }
    inner.addEventListener('pointerup', endDrag);
    inner.addEventListener('pointercancel', endDrag);
  }

  function renderNotifList(notifications) {
    if (!notifications.length) {
      notifList.innerHTML = '<div class="notif-empty">No notifications yet.</div>';
      return;
    }
    notifList.innerHTML = notifications.map(function (n) {
      const meta = notifTypeMeta(n.type);
      return (
        '<div class="notif-item' + (n.read ? '' : ' unread') + '" data-id="' + escapeHtml(n.id) + '">' +
          '<div class="notif-item-delete-hint"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></div>' +
          '<div class="notif-item-inner">' +
            '<div class="notif-item-msg">' + meta.icon + ' ' + escapeHtml(n.message) + '</div>' +
            '<div class="notif-item-time">' + formatRelative(n.createdAt) + '</div>' +
            '<button type="button" class="notif-item-close" aria-label="Delete notification" title="Delete"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
          '</div>' +
        '</div>'
      );
    }).join('');
    notifList.querySelectorAll('.notif-item').forEach(wireNotifSwipe);
  }

  function openNotifPanel() {
    notifPanelOpen = true;
    notifPanel.classList.add('active');
    callAdmin('notifications.list').then(function (d) {
      if (!d || !d.ok) return;
      notifCache = d.notifications;
      renderNotifList(notifCache);
      updateNavDots();
      if (d.unreadCount > 0) {
        callAdmin('notifications.markAllRead').then(function (r) {
          if (r && r.ok) {
            notifCache.forEach(function (n) {
                n.read = true;
            });
            updateNavDots();
            setNotifUnread(0);
          }
        });
      }
    });
  }
  function closeNotifPanel() {
    notifPanelOpen = false;
    notifPanel.classList.remove('active');
  }
  notifBellBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    if (notifPanelOpen) closeNotifPanel(); else openNotifPanel();
  });
  notifPanel.addEventListener('click', function (e) {
      e.stopPropagation();
  });
  document.addEventListener('click', function (e) {
    if (notifPanelOpen && !notifPanel.contains(e.target) && e.target !== notifBellBtn) closeNotifPanel();
  });
  document.addEventListener('click', function (e) {
    const day = e.target.closest('.activity-day[data-date]');
    document.querySelectorAll('.activity-day.show-date').forEach(function (el) {
        if (el !== day) el.classList.remove('show-date');
    });
    if (day) day.classList.toggle('show-date');
  });
  document.getElementById('notifMarkAllBtn').addEventListener('click', function () {
    callAdmin('notifications.markAllRead').then(function (d) {
      if (d && d.ok) {
        notifCache.forEach(function (n) {
            n.read = true;
        });
        renderNotifList(notifCache);
        updateNavDots();
        setNotifUnread(0);
      }
    });
  });
  document.getElementById('notifClearAllBtn').addEventListener('click', function () {
    callAdmin('notifications.clearAll').then(function (d) {
      if (d && d.ok) {
        notifCache = [];
        renderNotifList(notifCache);
        updateNavDots();
        setNotifUnread(0);
      }
    });
  });

  function loadNotifications() {
    return callAdmin('notifications.list').then(function (d) {
      if (!d || !d.ok) return;
      notifCache = d.notifications;
      if (!notifPanelOpen) renderNotifList(notifCache);
      updateNavDots();
      setNotifUnread(d.unreadCount);
    });
  }
  let notifPollTimer = null;
  function startNotifPolling() {
    loadNotifications();
    if (!notifPollTimer) notifPollTimer = setInterval(loadNotifications, 20000);
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function avatarUrl(id, avatar) {
    if (avatar) return 'https://cdn.discordapp.com/avatars/' + id + '/' + avatar + '.png?size=64';
    let idx = 0;
    try {
        idx = Number((BigInt(id || '0') >> 22n) % 6n);
    } catch (e) {
        idx = 0;
    }
    return 'https://cdn.discordapp.com/embed/avatars/' + idx + '.png';
  }
  function reviewAvatarUrl(r) {
    if (r.avatar && /^https?:\/\//.test(r.avatar)) return r.avatar;
    return avatarUrl(r.discordId, null);
  }
  function formatDuration(ms) {
    if (!ms) return '0m';
    const totalMin = Math.floor(ms / 60000);
    const days = Math.floor(totalMin / 1440);
    const hours = Math.floor((totalMin % 1440) / 60);
    const mins = totalMin % 60;
    if (days > 0) return days + 'd ' + hours + 'h';
    if (hours > 0) return hours + 'h ' + mins + 'm';
    return mins + 'm';
  }
  function formatDateTime(ms) {
    if (!ms) return '—';
    try {
        return new Date(ms).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
    catch (e) {
        return '—';
    }
  }
  function formatRelative(ms) {
    if (!ms) return '—';
    const diff = Date.now() - ms;
    const min = Math.round(diff / 60000);
    if (min < 1) return 'just now';
    if (min < 60) return min + 'm ago';
    const hr = Math.round(min / 60);
    if (hr < 24) return hr + 'h ago';
    const days = Math.round(hr / 24);
    return days + 'd ago';
  }
  function emptyRow(colspan, text) {
    return '<tr class="empty-row"><td colspan="' + colspan + '">' + escapeHtml(text) + '</td></tr>';
  }
  const sidebar = document.getElementById('sidebar');
  const viewTitle = document.getElementById('viewTitle');
  const VIEW_TITLES = {
    overview: 'Overview', members: 'Members', leaderboard: 'Leaderboards', staff: 'Staff Team', staffActivity: 'Activity',
    staffApps: 'Staff Applications', partnerLogs: 'Creators', partnerRankup: 'Partner Rankup Requests', reports: 'Bug Reports', scams: 'Scam Database',
    logs: 'Action Logs', excuses: 'Excuses', warns: 'Warns', reviews: 'Reviews', drops: 'Publish Drop', capeGift: 'Cloak Gift', cosmetics: 'Profile Styles', giveaway: 'Publish Giveaway', tickets: 'Tickets',
    ticketArchive: 'Ticket Archive', autoreplies: 'Auto Replies', scamFilter: 'Scam Filter', statusPage: 'Status Page', liteBoosts: 'Lite Boosts', linkFilter: 'Link Filter', launcherBans: 'Launcher Bans', partnerPage: 'Partner Page', trials: 'Trials', myTrial: 'My Trial',
    partnerData: 'Partner Data', partnerAssets: 'Partner Assets', partnerEmails: 'Partner Emails', voting: 'Frost Vote'
  };
  const VIEW_LOADERS = {
    overview: loadOverview, members: function () {}, leaderboard: loadLeaderboard, staff: loadStaff,
    staffActivity: function () {
        loadStaffActivity(currentStaffActivityFilter);
    },
    staffApps: function () {
        loadRecruitment();
        loadStaffApps(currentStaffAppsFilter);
    },
    partnerLogs: function () {
        loadPartnerLogs();
        loadBannedWords();
    },
    partnerRankup: function () {
        loadPartnerRankupRequests(currentPartnerRankupFilter);
    },
    reports: function () {
        loadBugReports(currentReportsFilter);
    },
    scams: function () {
        loadScams(currentScamsFilter);
    }, logs: loadLogs, excuses: loadExcuses, warns: loadWarns, reviews: loadReviews,
    capeGift: function () {
        loadCapeGiftPage();
    },
    cosmetics: function () {
        document.getElementById('cosmeticsQuery').focus();
    },
    drops: function () {
        loadDropCapeOptions();
    }, giveaway: function () {}, tickets: loadTickets,
    ticketArchive: function () {
        loadTicketArchive(currentTicketArchiveFilter);
    },
    autoreplies: function () {
        loadAutoreplies();
    },
    scamFilter: function () {
        loadScamFilter();
    },
    statusPage: function () {
        loadStatusPage();
    },
    liteBoosts: function () {
        loadLiteBoosts();
    },
    partnerPage: function () {
        return loadPartnerPage();
    },
    linkFilter: function () {
        loadLinkFilter();
    },
    voting: function () {
        return loadVoting();
    },
    launcherBans: function () {
        return Promise.all([loadLauncherAppeals(), loadLauncherBans()]);
    },
    trials: function () {
        return loadTrials();
    },
    myTrial: function () {
        return loadMyTrial();
    },
    partnerData: function () {
        loadPartnerData();
    },
    partnerAssets: function () {
        return loadPartnerAssets();
    },
    partnerEmails: function () {
        const view = document.getElementById('view-partnerEmails');
        if (view._tabPanes) selectViewTab(view, 0);
        return loadPartnerEmails();
    }
  };
  let currentView = 'overview';

  function showView(view) {
    currentView = view;
    document.querySelectorAll('.nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.view === view);
    });
    document.querySelectorAll('.view').forEach(function (el) {
      el.classList.toggle('active', el.id === 'view-' + view);
    });
    viewTitle.textContent = VIEW_TITLES[view] || view;
    sidebar.classList.remove('open');
    revealNavItem(view);
    if (VIEW_LOADERS[view]) VIEW_LOADERS[view]();
    markViewNotifsRead(view);
  }

  document.querySelectorAll('.nav-item').forEach(function (btn) {
    btn.addEventListener('click', function () {
        showView(btn.dataset.view);
    });
  });
  document.querySelectorAll('[data-goto]').forEach(function (btn) {
    btn.addEventListener('click', function () {
        showView(btn.dataset.goto);
    });
  });
  document.getElementById('mobileMenuBtn').addEventListener('click', function () {
      sidebar.classList.toggle('open');
  });
  document.getElementById('sidebarToggle').addEventListener('click', function () {
      sidebar.classList.remove('open');
  });

  const refreshBtn = document.getElementById('refreshBtn');
  refreshBtn.addEventListener('click', function () {
    refreshBtn.classList.add('spinning');
    Promise.resolve((VIEW_LOADERS[currentView] || function () {})()).finally(function () {
      setTimeout(function () {
          refreshBtn.classList.remove('spinning');
      }, 300);
    });
  });
  function animateCount(el, endValue) {
    const start = 0;
    const duration = 700;
    const startTime = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = Math.round(start + (endValue - start) * eased).toLocaleString('en-US');
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  let canReviewApplications = false;
  let canPublishContent = false;
  let canKickStaff = false;
  let isOwner = false;
  let hasTrial = false;
  let canPartnerEmails = false;
  let myUserId = '';
  function updateNavGroupVisibility() {
    const children = Array.from(document.getElementById('sidebarNav').children);
    children.forEach(function (el, i) {
      if (!el.classList.contains('nav-group-label')) return;
      let hasVisibleItem = false;
      for (let j = i + 1; j < children.length; j++) {
        const sib = children[j];
        if (sib.classList.contains('nav-group-label')) break;
        if (sib.style.display !== 'none') {
            hasVisibleItem = true;
            break;
        }
      }
      el.style.display = hasVisibleItem ? '' : 'none';
    });
  }
  function applyRolePermissions() {
    document.querySelectorAll('[data-requires="highStaff"]').forEach(function (el) {
        el.style.display = canReviewApplications ? '' : 'none';
    });
    document.querySelectorAll('[data-requires="management"]').forEach(function (el) {
        el.style.display = canPublishContent ? '' : 'none';
    });
    document.querySelectorAll('[data-requires="owner"]').forEach(function (el) {
        el.style.display = isOwner ? '' : 'none';
    });
    document.querySelectorAll('[data-requires="trial"]').forEach(function (el) {
        el.style.display = hasTrial ? '' : 'none';
    });
    document.querySelectorAll('[data-requires="partnerEmails"]').forEach(function (el) {
        el.style.display = canPartnerEmails ? '' : 'none';
    });
    updateNavGroupVisibility();
  }
  function renderStatGrid(containerId, cards) {
    document.getElementById(containerId).innerHTML = cards.map(function (c) {
      const targetAttr = c[0] != null ? ' data-target="' + c[0] + '"' : '';
      return '<div class="stat-card"><div class="num' + (c[2] ? ' ' + c[2] : '') + '"' + targetAttr + '>' + (c[0] != null ? 0 : '—') + '</div><div class="label">' + escapeHtml(c[1]) + '</div></div>';
    }).join('');
    document.querySelectorAll('#' + containerId + ' .num[data-target]').forEach(function (el) {
      animateCount(el, parseInt(el.dataset.target, 10) || 0);
    });
  }
  function loadOverview() {
    return callAdmin('overview').then(function (d) {
      if (!d || !d.ok) {
        if (d && d.error && d.error !== 'forbidden') showToast('Could not load overview: ' + d.error, 'error');
        return;
      }
      canReviewApplications = !!d.canReviewApplications;
      canPublishContent = !!d.canPublishContent;
      canKickStaff = !!d.canKickStaff;
      isOwner = !!d.isOwner;
      hasTrial = !!d.hasTrial;
      canPartnerEmails = !!d.canPartnerEmails;
      myUserId = (d.user && d.user.id) || '';
      applyRolePermissions();
      setBadge('badgePartnerEmails', d.partnerEmailsPending || 0);
      if (hasTrial && location.hash === '#trial' && currentView !== 'myTrial') {
        history.replaceState(null, '', location.pathname + location.search);
        showView('myTrial');
      }
      loadReputationLeaderboard(5);
      const userTagEl = document.getElementById('userTag');
      userTagEl.textContent = d.myRank || 'Staff';
      userTagEl.style.color = d.myRankColor || '';

      if (d.role !== 'management') {
        document.getElementById('overviewManagement').style.display = 'none';
        document.getElementById('overviewStaff').style.display = '';
        renderStatGrid('myOverviewStats', [
          [d.myStats.solvedTickets, 'Solved tickets'],
          [d.myStats.totalClaims, 'Total claims'],
          [d.myStats.unclaimedTickets, 'Unclaimed'],
          [d.myStreak || 0, 'Current streak'],
          [d.myPeakStreak || 0, 'Peak streak'],
          [d.myReviewCount || 0, 'Reviews'],
        ]);
        renderRankupPanel(d.myRankup ? [d.myRankup] : [], 'myRankupList');
        renderActivityCalendar('myActivityCalendar', d.myActivityCalendar || []);
        myActivityMap = {};
        (d.myActivityCalendar || []).forEach(function (day) {
            myActivityMap[day.date] = !!day.active;
        });
        myExcuseDaysMap = d.myExcuseDays || {};
        if (excuseCalMonth) renderExcuseCalendar();

        const inactivityBanner = document.getElementById('inactivityBanner');
        if ((d.daysSinceLastActive || 0) >= 2) {
          document.getElementById('inactivityBannerDays').textContent = 'Last active ' + d.daysSinceLastActive + ' days ago.';
          inactivityBanner.style.display = '';
        } else {
          inactivityBanner.style.display = 'none';
        }

        const warningsPanel = document.getElementById('myWarningsPanel');
        const warnings = d.myWarnings || [];
        if (warnings.length) {
          warningsPanel.style.display = '';
          document.getElementById('myWarningsList').innerHTML = warnings.map(function (w) {
            return '<div class="app-card"><div class="app-card-details"><span>Warned by <strong>' + escapeHtml(w.warnedByUsername || w.warnedBy) + '</strong> · ' + formatDateTime(w.warnedAt) + '</span></div><div class="app-card-a" style="margin-top:8px;">' + escapeHtml(w.reason) + '</div></div>';
          }).join('');
        } else {
          warningsPanel.style.display = 'none';
        }

        const unclaimedPanel = document.getElementById('myUnclaimedPanel');
        const unclaimed = d.myUnclaimedReplyWarnings || [];
        if (unclaimed.length) {
          unclaimedPanel.style.display = '';
          document.getElementById('myUnclaimedTable').innerHTML =
            '<thead><tr><th>Ticket</th><th>When</th></tr></thead><tbody>' +
            unclaimed.map(function (f) {
                return '<tr><td>' + escapeHtml(f.channelName) + '</td><td class="mono">' + formatRelative(f.timestamp) + '</td></tr>';
            }).join('') +
            '</tbody>';
        } else {
          unclaimedPanel.style.display = 'none';
        }
        return;
      }

      document.getElementById('overviewManagement').style.display = '';
      document.getElementById('overviewStaff').style.display = 'none';
      renderStatGrid('overviewStats', [
        [d.onlineNow, 'Discord online now'],
        [d.playingNow, 'Playing FrostClient'],
        [d.memberCount, 'Server members'],
        [d.newUsersToday, 'New members today'],
        [d.newUsersWeek, 'New members this week'],
        [d.partnerCount, 'Creators'],
        [d.totalPlayersSeen, 'Total players seen'],
        [d.openTickets, 'Open tickets'],
        [d.unclaimedOpenTickets, 'Unclaimed open tickets', d.unclaimedOpenTickets > 0 ? 'warn' : ''],
        [d.oldestUnclaimedTicketAt ? Math.round((Date.now() - d.oldestUnclaimedTicketAt) / 3600000) : 0, 'Oldest unclaimed (hours)'],
        [d.staffAtClaimLimit, 'Staff at claim limit', d.staffAtClaimLimit > 0 ? 'warn' : ''],
        [d.totalReviews, 'Reviews'],
        [d.pendingStaffApps, 'Pending staff apps'],
        [d.mediaSignupsToday, 'Media signups today'],
        [d.scamsToday, 'Scams today', d.scamsToday > 0 ? 'warn' : ''],
        [d.scamsTotal, 'Scams logged (all-time)']
      ]);
      setBadge('badgeStaffApps', d.pendingStaffApps);
      if (d.pendingLauncherAppeals != null) setBadge('badgeLauncherAppeals', d.pendingLauncherAppeals);
      return Promise.all([
        loadGrowthChart(currentGrowthGranularity),
        callAdmin('staff.rankups').then(function (rd) {
            if (rd && rd.ok) renderRankupPanel(rd.rankups || []);
        }),
        loadActivityLeaderboard(5)
      ]);
    });
  }

  function renderActivityLeaderboard(entries) {
    const list = document.getElementById('activityLeaderboardList');
    if (!list) return;
    list.innerHTML = entries.map(function (m, i) {
      return '<div class="lb-row" data-lb-id="' + escapeHtml(m.id) + '" data-lb-name="' + escapeHtml(m.username || m.id) + '">' +
        '<span class="lb-rank">#' + (i + 1) + '</span>' +
        '<img class="lb-avatar" src="' + avatarUrl(m.id, m.avatar) + '"/>' +
        '<span class="lb-name">' + escapeHtml(m.username || m.id) + '</span>' +
        '<span class="lb-count">' + m.weeklyMessages + ' msg</span>' +
      '</div>';
    }).join('') || '<p style="color:var(--muted);font-size:13px;">No chat activity recorded this week yet.</p>';
    list.querySelectorAll('.lb-row[data-lb-id]').forEach(function (row) {
      row.addEventListener('click', function () {
          openStaffCalendar(row.dataset.lbId, row.dataset.lbName);
      });
    });
  }
  function loadActivityLeaderboard(limit) {
    return callAdmin('staff.activityLeaderboard', { limit: limit }).then(function (d) {
      if (d && d.ok) renderActivityLeaderboard(d.leaderboard || []);
    });
  }
  const activityLeaderboardMoreBtn = document.getElementById('activityLeaderboardMoreBtn');
  if (activityLeaderboardMoreBtn) {
    activityLeaderboardMoreBtn.addEventListener('click', function () {
      loadActivityLeaderboard(20);
      activityLeaderboardMoreBtn.style.display = 'none';
    });
  }

  function renderReputationLeaderboard(entries) {
    const list = document.getElementById('reputationLeaderboardList');
    if (!list) return;
    list.innerHTML = entries.map(function (m, i) {
      return '<div class="lb-row" data-lb-id="' + escapeHtml(m.id) + '" data-lb-name="' + escapeHtml(m.username || m.id) + '" data-lb-avatar="' + escapeHtml(m.avatar || '') + '">' +
        '<span class="lb-rank">#' + (i + 1) + '</span>' +
        '<img class="lb-avatar" src="' + avatarUrl(m.id, m.avatar) + '"/>' +
        '<span class="lb-name">' + escapeHtml(m.username || m.id) + '</span>' +
        '<span class="lb-count">' + m.reputation + ' rep</span>' +
      '</div>';
    }).join('') || '<p style="color:var(--muted);font-size:13px;">No reputation given out yet.</p>';
    list.querySelectorAll('.lb-row[data-lb-id]').forEach(function (row) {
      row.addEventListener('click', function () {
        openReputationHistory(row.dataset.lbId, row.dataset.lbName, row.dataset.lbAvatar);
      });
    });
  }
  function loadReputationLeaderboard(limit) {
    return callAdmin('reputation.list', { limit: limit }).then(function (d) {
      if (d && d.ok) renderReputationLeaderboard(d.leaderboard || []);
    });
  }
  const reputationLeaderboardMoreBtn = document.getElementById('reputationLeaderboardMoreBtn');
  if (reputationLeaderboardMoreBtn) {
    reputationLeaderboardMoreBtn.addEventListener('click', function () {
      loadReputationLeaderboard(50);
      reputationLeaderboardMoreBtn.style.display = 'none';
    });
  }

  const reputationHistoryModal = document.getElementById('reputationHistoryModal');
  function openReputationHistory(userId, username, avatar) {
    document.getElementById('reputationHistoryTitle').textContent = (username || userId) + ' — Reputation history';
    const list = document.getElementById('reputationHistoryList');
    list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Loading…</p>';
    reputationHistoryModal.classList.add('active');
    callAdmin('reputation.history', { userId: userId }).then(function (d) {
      if (!d || !d.ok) {
          list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Could not load history.</p>';
          return;
      }
      const history = d.history || [];
      if (!history.length) {
          list.innerHTML = '<p style="color:var(--muted);font-size:13px;">No reputation history yet.</p>';
          return;
      }
      list.innerHTML = history.map(function (h) {
        const sign = h.type === 'remove' ? '−1' : '+1';
        const signClass = h.type === 'remove' ? 'denied' : 'accepted';
        return '<div class="app-card">' +
          '<div class="app-card-details" style="align-items:center;">' +
            '<img class="lb-avatar" src="' + avatarUrl(h.giverId, h.giverAvatar) + '"/>' +
            '<strong>' + escapeHtml(h.giverUsername || h.giverId) + '</strong>' +
            ' <span class="pill ' + signClass + '">' + sign + '</span>' +
            ' <span style="color:var(--muted);">' + formatRelative(h.timestamp) + '</span>' +
          '</div>' +
          (h.reason ? '<div class="app-card-a" style="margin-top:8px;">' + escapeHtml(h.reason) + '</div>' : '') +
        '</div>';
      }).join('');
    });
  }
  document.getElementById('reputationHistoryCloseBtn').addEventListener('click', function () {
      reputationHistoryModal.classList.remove('active');
  });
  reputationHistoryModal.addEventListener('click', function (e) {
      if (e.target === reputationHistoryModal) reputationHistoryModal.classList.remove('active');
  });

  let currentGrowthGranularity = 'day';
  document.querySelectorAll('#growthGranularityFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#growthGranularityFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentGrowthGranularity = btn.dataset.granularity;
      loadGrowthChart(currentGrowthGranularity);
    });
  });
  function loadGrowthChart(granularity) {
    document.getElementById('growthChartSub').textContent = granularity === 'week' ? 'Weekly joins, last 12 weeks' : 'Daily joins, last 30 days';
    return callAdmin('members.growth', { granularity: granularity }).then(function (d) {
      if (d && d.ok) renderGrowthChart(d.buckets || [], granularity);
    });
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    return el;
  }
  function renderGrowthChart(buckets, granularity) {
    const svg = document.getElementById('growthChart');
    const tooltip = document.getElementById('growthChartTooltip');
    svg.innerHTML = '';
    const total = buckets.reduce(function (s, b) {
        return s + b.count;
    }, 0);
    const wrap = svg.parentElement;
    const W = Math.max(1, Math.round(wrap.getBoundingClientRect().width));
    const H = 220;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    if (!buckets.length || total === 0) {
      const empty = svgEl('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'chart-axis-label' });
      empty.textContent = 'No new members recorded in this window yet.';
      svg.appendChild(empty);
      return;
    }
    const PAD_L = 34, PAD_R = 8, PAD_T = 16, PAD_B = 26;
    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;
    const maxVal = Math.max(1, Math.max.apply(null, buckets.map(function (b) {
        return b.count;
    })));
    const niceMax = Math.ceil(maxVal * 1.2) || 1;
    const xStep = buckets.length > 1 ? plotW / (buckets.length - 1) : 0;
    function xPix(i) {
        return PAD_L + i * xStep;
    }
    function yPix(v) {
        return PAD_T + plotH - (v / niceMax) * plotH;
    }

    for (let i = 0; i <= 2; i++) {
      const v = Math.round((niceMax / 2) * i);
      const y = yPix(v);
      svg.appendChild(svgEl('line', { x1: PAD_L, x2: W - PAD_R, y1: y, y2: y, stroke: 'rgba(255,255,255,0.06)', 'stroke-width': 1 }));
      const label = svgEl('text', { x: PAD_L - 8, y: y + 4, 'text-anchor': 'end', class: 'chart-axis-label' });
      label.textContent = String(v);
      svg.appendChild(label);
    }

    let linePath = '', areaPath = '';
    buckets.forEach(function (b, i) {
      const x = xPix(i), y = yPix(b.count);
      linePath += (i === 0 ? 'M' : 'L') + x + ' ' + y + ' ';
    });
    areaPath = 'M' + xPix(0) + ' ' + yPix(0) + ' L' + linePath.slice(1) + 'L' + xPix(buckets.length - 1) + ' ' + yPix(0) + ' Z';
    svg.appendChild(svgEl('path', { d: areaPath, fill: 'var(--accent)', opacity: '0.12', stroke: 'none' }));
    svg.appendChild(svgEl('path', { d: linePath.trim(), fill: 'none', stroke: 'var(--accent)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));

    const firstLabel = svgEl('text', { x: xPix(0), y: H - 6, 'text-anchor': 'start', class: 'chart-axis-label' });
    firstLabel.textContent = buckets[0].date;
    svg.appendChild(firstLabel);
    const lastLabel = svgEl('text', { x: xPix(buckets.length - 1), y: H - 6, 'text-anchor': 'end', class: 'chart-axis-label' });
    lastLabel.textContent = buckets[buckets.length - 1].date;
    svg.appendChild(lastLabel);

    const hoverDot = svgEl('circle', { r: 4.5, fill: 'var(--accent)', stroke: 'var(--bg-panel)', 'stroke-width': 2, opacity: 0 });
    svg.appendChild(hoverDot);
    const crosshair = svgEl('line', { x1: 0, x2: 0, y1: PAD_T, y2: H - PAD_B, stroke: 'var(--border-strong)', 'stroke-width': 1, opacity: 0 });
    svg.appendChild(crosshair);
    const hitRect = svgEl('rect', { x: PAD_L, y: 0, width: plotW, height: H, fill: 'transparent' });
    svg.appendChild(hitRect);

    function updateHover(clientX) {
      const rect = svg.getBoundingClientRect();
      const relX = (clientX - rect.left) * (W / rect.width);
      let idx = Math.round((relX - PAD_L) / (xStep || 1));
      idx = Math.max(0, Math.min(buckets.length - 1, idx));
      const b = buckets[idx];
      const x = xPix(idx), y = yPix(b.count);
      hoverDot.setAttribute('cx', x); hoverDot.setAttribute('cy', y); hoverDot.setAttribute('opacity', 1);
      crosshair.setAttribute('x1', x); crosshair.setAttribute('x2', x); crosshair.setAttribute('opacity', 1);
      const wrapRect = wrap.getBoundingClientRect();
      tooltip.style.left = ((x / W) * wrapRect.width) + 'px';
      tooltip.style.top = ((y / H) * wrapRect.height) + 'px';
      const dateLabel = granularity === 'week' ? 'Week of ' + b.date : b.date;
      tooltip.innerHTML = '<div class="val">+' + b.count + ' member' + (b.count === 1 ? '' : 's') + '</div><div class="date">' + dateLabel + '</div>';
      tooltip.classList.add('show');
    }
    function clearHover() {
      hoverDot.setAttribute('opacity', 0);
      crosshair.setAttribute('opacity', 0);
      tooltip.classList.remove('show');
    }
    hitRect.addEventListener('mousemove', function (e) {
        updateHover(e.clientX);
    });
    hitRect.addEventListener('mouseleave', clearHover);
    hitRect.addEventListener('touchstart', function (e) {
        if (e.touches[0]) updateHover(e.touches[0].clientX);
    }, { passive: true });
    hitRect.addEventListener('touchmove', function (e) {
        if (e.touches[0]) updateHover(e.touches[0].clientX);
    }, { passive: true });
    hitRect.addEventListener('touchend', function () {
        setTimeout(clearHover, 1500);
    }, { passive: true });
  }

  function renderRankupPanel(rankups, containerId) {
    const list = document.getElementById(containerId || 'rankupList');
    if (!rankups.length) {
        list.innerHTML = '<p style="color:var(--muted);font-size:13px;">Everyone is either fully ranked up or awaiting manual review.</p>';
        return;
    }
    list.innerHTML = rankups.map(function (r) {
      if (r.maxRankReached) {
        return (
          '<div class="rankup-card">' +
            '<div class="rankup-head">' +
              '<img class="rankup-avatar" src="' + avatarUrl(r.id, r.avatar) + '"/>' +
              '<span class="rankup-name">' + userLink(r.id, r.username) + '</span>' +
              '<span class="rankup-path">' + escapeHtml(r.currentRank) + ' · Max rank reached</span>' +
            '</div>' +
            '<div class="rankup-progress">' +
              '<div class="progress-row"><span class="progress-label" style="min-width:auto;">' + r.tickets.current + ' tickets solved</span></div>' +
              '<div class="progress-row"><span class="progress-label" style="min-width:auto;">' + r.reps.current + ' reputation</span></div>' +
            '</div>' +
          '</div>'
        );
      }
      const ticketsPct = Math.min(100, Math.round((r.tickets.current / r.tickets.needed) * 100));
      const rows = [
        '<div class="progress-row"><span class="progress-check ' + (r.tickets.ok ? 'ok' : 'no') + '">' + (r.tickets.ok ? '✓' : '✕') + '</span>' +
          '<span class="progress-label">' + r.tickets.current + '/' + r.tickets.needed + ' tickets</span>' +
          '<div class="progress-bar"><div class="progress-bar-fill ' + (r.tickets.ok ? 'ok' : '') + '" style="width:' + ticketsPct + '%;"></div></div></div>'
      ];
      if (r.reps) {
        const repsPct = Math.min(100, Math.round((r.reps.current / r.reps.needed) * 100));
        rows.push(
          '<div class="progress-row"><span class="progress-check ' + (r.reps.ok ? 'ok' : 'no') + '">' + (r.reps.ok ? '✓' : '✕') + '</span>' +
            '<span class="progress-label">' + r.reps.current + '/' + r.reps.needed + ' reputation</span>' +
            '<div class="progress-bar"><div class="progress-bar-fill ' + (r.reps.ok ? 'ok' : '') + '" style="width:' + repsPct + '%;"></div></div></div>'
        );
      }
      rows.push(
        '<div class="progress-row"><span class="progress-check ' + (r.activity.ok ? 'ok' : 'no') + '">' + (r.activity.ok ? '✓' : '✕') + '</span>' +
          '<span class="progress-label" style="min-width:auto;">' + escapeHtml(r.activity.label) + '</span></div>'
      );
      return (
        '<div class="rankup-card">' +
          '<div class="rankup-head">' +
            '<img class="rankup-avatar" src="' + avatarUrl(r.id, r.avatar) + '"/>' +
            '<span class="rankup-name">' + userLink(r.id, r.username) + '</span>' +
            '<span class="rankup-path">' + escapeHtml(r.currentRank) + ' → ' + escapeHtml(r.nextRank) + (r.eligible ? ' · <span class="eligible-check"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>eligible</span>' : '') + '</span>' +
          '</div>' +
          '<div class="rankup-progress">' + rows.join('') + '</div>' +
        '</div>'
      );
    }).join('');
  }

  function setBadge(id, count) {
    const el = document.getElementById(id);
    if (!el) return;
    if (count > 0) {
        el.textContent = String(count);
        el.style.display = '';
    }
    else {
        el.style.display = 'none';
    }
  }

  const STREAK_FIRE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/></svg>';
  const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  function monthLabelHtml(dateObj, isFirst) {
    return '<div class="activity-cal-month-label' + (isFirst ? ' first' : '') + '">' + MONTH_NAMES[dateObj.getMonth()] + ' ' + dateObj.getFullYear() + '</div>';
  }
  function monthPadHtml(dateObj) {
    const pad = (dateObj.getDay() + 6) % 7;
    let html = '';
    for (let i = 0; i < pad; i++) html += '<div class="activity-day empty"></div>';
    return html;
  }
  function computeStreakDates(days) {
    const set = new Set();
    if (!days.length) return set;
    let idx = days.length - 1;
    if (!days[idx].active) {
      idx -= 1;
      if (idx < 0 || !days[idx].active) return set;
    }
    while (idx >= 0 && days[idx].active) {
      set.add(days[idx].date);
      idx--;
    }
    return set;
  }
  function renderActivityCalendar(containerId, days, opts) {
    opts = opts || {};
    const excuseDays = opts.excuseDays || {};
    const streakDates = computeStreakDates(days);
    const todayStr = new Date().toISOString().slice(0, 10);
    const joinedStr = opts.joinedDate ? new Date(opts.joinedDate).toISOString().slice(0, 10) : null;
    const kickedStr = opts.kickedDate ? new Date(opts.kickedDate).toISOString().slice(0, 10) : null;
    const weekdayHtml = WEEKDAY_LABELS.map(function (w) {
        return '<div class="activity-cal-weekday">' + w + '</div>';
    }).join('');
    let bodyHtml = '';
    if (days.length) {
      const parts = days[0].date.split('-');
      const firstDate = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      bodyHtml += monthLabelHtml(firstDate, true) + monthPadHtml(firstDate);
    }
    days.forEach(function (d, i) {
      const dayNum = Number(d.date.slice(8, 10));
      if (i > 0 && dayNum === 1) {
        const parts = d.date.split('-');
        const monthStart = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
        bodyHtml += monthLabelHtml(monthStart, false) + monthPadHtml(monthStart);
      }
      const isToday = d.date === todayStr;
      const excuse = excuseDays[d.date];
      const inStreak = streakDates.has(d.date);
      const isJoined = joinedStr === d.date;
      const isKicked = kickedStr === d.date;
      const isPendingExcuse = excuse && (excuse.status || 'pending') === 'pending';
      const cls = 'activity-day' + (d.active ? ' active' : '') + (isToday && !d.active ? ' inactive-today' : '') + (excuse ? ' has-excuse' : '') + (isPendingExcuse ? ' is-pending-excuse' : '') + (inStreak ? ' in-streak' : '') + (isJoined ? ' is-joined' : '') + (isKicked ? ' is-kicked' : '');
      bodyHtml += '<div class="' + cls + '" data-date="' + d.date + '">' + (inStreak ? '<span class="streak-icon">' + STREAK_FIRE_SVG + '</span>' : dayNum) + '</div>';
    });
    document.getElementById(containerId).innerHTML = weekdayHtml + bodyHtml;
    if (opts.onExcuseClick) {
      document.querySelectorAll('#' + containerId + ' .activity-day.has-excuse').forEach(function (el) {
        el.addEventListener('click', function () {
            opts.onExcuseClick(excuseDays[el.dataset.date]);
        });
      });
    }
  }

  const excuseModal = document.getElementById('excuseModal');
  const excuseCalGrid = document.getElementById('excuseCalGrid');
  const excuseCalLabel = document.getElementById('excuseCalLabel');
  let excuseCalMonth = null;
  let excuseSelectedDays = new Set();
  let myActivityMap = {};
  let myExcuseDaysMap = {};

  function renderExcuseCalendar() {
    const year = excuseCalMonth.getFullYear(), month = excuseCalMonth.getMonth();
    excuseCalLabel.textContent = MONTH_NAMES[month] + ' ' + year;
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const todayKey = localDateKey(new Date());
    let html = '';
    for (let i = 0; i < startOffset; i++) html += '<div class="lite-cal-day empty"></div>';
    for (let day = 1; day <= daysInMonth; day++) {
      const key = localDateKey(new Date(year, month, day));
      const isSelected = excuseSelectedDays.has(key);
      const isToday = key === todayKey;
      const hasExcuse = !!myExcuseDaysMap[key];
      const isKnownDay = Object.prototype.hasOwnProperty.call(myActivityMap, key);
      const needsExcuse = !isToday && !hasExcuse && isKnownDay && !myActivityMap[key];
      const cls = 'lite-cal-day' + (isSelected ? ' selected' : '') + (isToday ? ' is-today' : '') + (needsExcuse ? ' needs-excuse' : '') + (hasExcuse ? ' has-excuse-marker' : '');
      html += '<div class="' + cls + '" data-date="' + key + '" title="' + (needsExcuse ? 'No excuse submitted for this inactive day' : hasExcuse ? 'Excuse already submitted' : '') + '">' + day + '</div>';
    }
    excuseCalGrid.innerHTML = html;
    excuseCalGrid.querySelectorAll('.lite-cal-day[data-date]').forEach(function (el) {
      el.addEventListener('click', function () {
        const key = el.dataset.date;
        if (excuseSelectedDays.has(key)) excuseSelectedDays.delete(key); else excuseSelectedDays.add(key);
        renderExcuseCalendar();
        updateExcuseDaysSummary();
      });
    });
  }
  function updateExcuseDaysSummary() {
    const n = excuseSelectedDays.size;
    document.getElementById('excuseDaysSummary').textContent = n ? (n + ' day' + (n === 1 ? '' : 's') + ' selected.') : 'No days selected.';
  }
  document.getElementById('excuseCalPrevBtn').addEventListener('click', function () {
      excuseCalMonth.setMonth(excuseCalMonth.getMonth() - 1);
      renderExcuseCalendar();
  });
  document.getElementById('excuseCalNextBtn').addEventListener('click', function () {
      excuseCalMonth.setMonth(excuseCalMonth.getMonth() + 1);
      renderExcuseCalendar();
  });

  function openExcuseModal() {
    document.getElementById('excuseReasonInput').value = '';
    excuseSelectedDays = new Set();
    excuseCalMonth = new Date();
    excuseCalMonth.setDate(1);
    renderExcuseCalendar();
    updateExcuseDaysSummary();
    excuseModal.classList.add('active');
  }
  document.getElementById('writeExcuseBtn').addEventListener('click', openExcuseModal);
  const writeExcuseBtn2 = document.getElementById('writeExcuseBtn2');
  if (writeExcuseBtn2) writeExcuseBtn2.addEventListener('click', openExcuseModal);
  document.getElementById('excuseCancelBtn').addEventListener('click', function () {
      excuseModal.classList.remove('active');
  });
  excuseModal.addEventListener('click', function (e) {
      if (e.target === excuseModal) excuseModal.classList.remove('active');
  });
  document.getElementById('excuseSubmitBtn').addEventListener('click', function () {
    const reason = document.getElementById('excuseReasonInput').value.trim();
    if (!reason) {
        showToast('Please write a reason.', 'error');
        return;
    }
    if (!excuseSelectedDays.size) {
        showToast('Select at least one inactive day.', 'error');
        return;
    }
    const btn = document.getElementById('excuseSubmitBtn');
    setBtnLoading(btn, true);
    callAdmin('staff.submitExcuse', { reason: reason, days: Array.from(excuseSelectedDays) }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast('Excuse submitted.', 'success');
        excuseModal.classList.remove('active');
        document.getElementById('inactivityBanner').style.display = 'none';
        if (currentView === 'excuses') loadExcuses();
      } else {
        showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
      }
    });
  });

  function excusePillClass(status) {
    if (status === 'approved') return 'accepted';
    if (status === 'rejected') return 'denied';
    return 'pending';
  }
  function renderExcuseCard(e) {
    const daysList = (e.days || []).slice().sort().join(', ');
    const decideBtns = (!e.status || e.status === 'pending') ? '<button class="btn-small success" data-action="approve">Approve</button><button class="btn-small danger" data-action="reject">Reject</button>' : '';
    const deleteBtn = canPublishContent ? '<button class="btn-small danger" data-action="delete">Delete</button>' : '';
    return (
      '<div class="app-card" id="excuse-' + e.id + '">' +
        '<div class="app-card-head">' +
          '<div class="app-card-user">' + userLink(e.userId, e.username || e.userId) + '</div>' +
          '<span class="pill ' + excusePillClass(e.status) + '">' + (e.status || 'pending') + '</span>' +
          ((decideBtns || deleteBtn) ? '<div class="app-card-actions">' + decideBtns + deleteBtn + '</div>' : '') +
        '</div>' +
        '<div class="app-card-details"><span>Was inactive: <strong>' + (e.inactiveDays > 30 ? '30+' : e.inactiveDays) + 'd</strong></span><span>Submitted: <strong>' + formatRelative(e.submittedAt) + '</strong></span>' + (daysList ? '<span>Days: <strong>' + escapeHtml(daysList) + '</strong></span>' : '') + '</div>' +
        '<div class="app-card-qa"><div><div class="app-card-q">Reason</div><div class="app-card-a">' + escapeHtml(e.reason) + '</div></div></div>' +
      '</div>'
    );
  }
  function wireExcuseActions(e) {
    const card = document.getElementById('excuse-' + e.id);
    if (!card) return;
    card.querySelectorAll('button[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.dataset.action;
        if (action === 'delete') {
          askConfirm('Delete excuse?', "Permanently removes " + (e.username || e.userId) + "'s excuse.", {}, function () {
            return callAdmin('staff.excuses.delete', { id: e.id }).then(function (d) {
              if (d && d.ok) {
                  showToast('Excuse deleted.', 'success');
                  loadExcuses();
              }
              else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
            });
          });
          return;
        }
        askConfirm(action === 'approve' ? 'Approve excuse?' : 'Reject excuse?', (e.username || e.userId) + "'s excuse.", {}, function () {
          return callAdmin('staff.excuses.decide', { id: e.id, decision: action }).then(function (d) {
            if (d && d.ok) {
                showToast('Excuse ' + action + 'd.', 'success');
                loadExcuses();
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    });
  }

  function loadExcuses() {
    document.getElementById('excusesAllPanel').style.display = canReviewApplications ? '' : 'none';
    const tasks = [
      callAdmin('staff.excuses.mine').then(function (d) {
        if (!d || !d.ok) return;
        const rows = d.excuses.map(function (e) {
          return '<tr><td style="max-width:320px;">' + escapeHtml(e.reason) + '</td><td class="mono">' + (e.days || []).length + 'd</td><td><span class="pill ' + excusePillClass(e.status) + '">' + (e.status || 'pending') + '</span></td><td class="mono">' + formatRelative(e.submittedAt) + '</td></tr>';
        }).join('') || emptyRow(4, "You haven't submitted any excuses yet.");
        document.getElementById('myExcusesTable').innerHTML =
          '<thead><tr><th>Reason</th><th>Days</th><th>Status</th><th>Submitted</th></tr></thead><tbody>' + rows + '</tbody>';
      })
    ];
    if (canReviewApplications) {
      tasks.push(callAdmin('staff.excuses.list').then(function (d) {
        if (!d || !d.ok) return;
        const list = document.getElementById('excusesList');
        list.innerHTML = d.excuses.map(renderExcuseCard).join('') || '<p style="color:var(--muted);font-size:13px;">No excuses submitted yet.</p>';
        d.excuses.forEach(wireExcuseActions);
      }));
    }
    return Promise.all(tasks);
  }
  function loadWarns() {
    document.getElementById('warnsAllPanel').style.display = canReviewApplications ? '' : 'none';
    const tasks = [
      callAdmin('staff.warns.mine').then(function (d) {
        if (!d || !d.ok) return;
        const rows = d.warns.map(function (w) {
          const statusPill = w.active ? '<span class="pill accepted">active</span>' : '<span class="pill denied">expired</span>';
          const expires = w.expiresAt ? formatDateTime(w.expiresAt) : 'Permanent';
          return '<tr><td style="max-width:280px;">' + escapeHtml(w.reason) + '</td><td><span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(w.warnedBy, w.warnedByAvatar) + '"/>' + userLink(w.warnedBy, w.warnedByUsername || w.warnedBy) + '</span></td><td>' + statusPill + '</td><td class="mono">' + expires + '</td><td class="mono">' + formatRelative(w.warnedAt) + '</td></tr>';
        }).join('') || emptyRow(5, "You don't have any warnings — nice.");
        document.getElementById('myWarnsTable').innerHTML =
          '<thead><tr><th>Reason</th><th>Warned by</th><th>Status</th><th>Expires</th><th>Issued</th></tr></thead><tbody>' + rows + '</tbody>' +
          (d.total ? '<tfoot><tr><td colspan="5" class="mono" style="color:var(--muted);">' + d.total + ' total warning(s) on record</td></tr></tfoot>' : '');
      })
    ];
    if (canReviewApplications) {
      tasks.push(callAdmin('staff.warns.list').then(function (d) {
        if (!d || !d.ok) return;
        const rows = d.warns.map(function (w) {
          const statusPill = w.active ? '<span class="pill accepted">active</span>' : '<span class="pill denied">expired</span>';
          const expires = w.expiresAt ? formatDateTime(w.expiresAt) : 'Permanent';
          return '<tr><td><span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(w.userId, w.targetAvatar) + '"/>' + userLink(w.userId, w.targetUsername || w.userId) + '</span></td><td style="max-width:280px;">' + escapeHtml(w.reason) + '</td><td><span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(w.warnedBy, w.warnedByAvatar) + '"/>' + userLink(w.warnedBy, w.warnedByUsername || w.warnedBy) + '</span></td><td class="mono">' + (d.totals[w.userId] || 1) + '</td><td>' + statusPill + '</td><td class="mono">' + expires + '</td><td class="mono">' + formatRelative(w.warnedAt) + '</td><td><button class="btn-small danger" data-warn-delete-id="' + escapeHtml(w.id) + '" data-warn-delete-target="' + escapeHtml(w.userId) + '">Delete</button></td></tr>';
        }).join('') || emptyRow(8, 'No warnings issued yet.');
        const table = document.getElementById('warnsAllTable');
        table.innerHTML =
          '<thead><tr><th>Member</th><th>Reason</th><th>Warned by</th><th>Total</th><th>Status</th><th>Expires</th><th>Issued</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
        table.querySelectorAll('button[data-warn-delete-id]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            const warnId = btn.dataset.warnDeleteId, targetId = btn.dataset.warnDeleteTarget;
            askConfirm('Delete this warning?', 'Permanently removes it from the record.', {}, function () {
              return callAdmin('staff.warns.delete', { id: warnId, targetId: targetId }).then(function (r) {
                if (r && r.ok) {
                    showToast('Warning deleted.', 'success');
                    loadWarns();
                }
                else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
              });
            });
          });
        });
      }));
    }
    return Promise.all(tasks);
  }

  const memberSearchInput = document.getElementById('memberSearchInput');
  const memberSearchBtn = document.getElementById('memberSearchBtn');
  const memberResults = document.getElementById('memberResults');

  let memberLiveSeq = 0;
  let memberLiveTimer = null;
  function renderMemberResults(members) {
    memberResults.innerHTML = members.map(function (m) {
        return renderMemberCard(m);
    }).join('');
    members.forEach(function (m) {
        wireMemberActions(m, document.getElementById('member-' + m.id), runMemberSearch);
    });
  }
  memberSearchInput.addEventListener('input', function () {
    clearTimeout(memberLiveTimer);
    const q = memberSearchInput.value.trim();
    if (!q) {
      memberLiveSeq++;
      memberResults.innerHTML = '';
      return;
    }
    if (/^\d{17,20}$/.test(q)) return;
    memberLiveTimer = setTimeout(function () {
      const my = ++memberLiveSeq;
      callAdmin('members.suggest', { query: q, full: true }).then(function (d) {
        if (my !== memberLiveSeq || memberSearchInput.value.trim() !== q || !d || !d.ok || !d.members) return;
        if (!d.members.length) {
          memberResults.innerHTML = '<p style="color:var(--muted);font-size:13px;">No members match “' + escapeHtml(q) + '”. Press Enter to search Discord directly.</p>';
          return;
        }
        renderMemberResults(d.members);
      });
    }, 180);
  });
  function runMemberSearch() {
    const query = memberSearchInput.value.trim();
    if (!query) return;
    clearTimeout(memberLiveTimer);
    memberLiveSeq++;
    memberResults.innerHTML = '<p style="color:var(--muted);font-size:13px;">Searching…</p>';
    callAdmin('members.search', { query: query }).then(function (d) {
      if (!d || !d.ok) {
          memberResults.innerHTML = '<p style="color:var(--danger);font-size:13px;">Search failed.</p>';
          return;
      }
      if (!d.members.length) {
          memberResults.innerHTML = '<p style="color:var(--muted);font-size:13px;">No members found.</p>';
          return;
      }
      memberResults.innerHTML = d.members.map(function (m) {
          return renderMemberCard(m);
      }).join('');
      d.members.forEach(function (m) {
          wireMemberActions(m, document.getElementById('member-' + m.id), runMemberSearch);
      });
    });
  }
  function attachUserSuggest(input, onPick) {
    if (!input || input.dataset.suggest) return;
    input.dataset.suggest = '1';
    input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-autocomplete', 'list');
    const box = document.createElement('div');
    box.className = 'user-suggest';
    box.setAttribute('role', 'listbox');
    box.hidden = true;
    document.body.appendChild(box);
    let items = [];
    let active = -1;
    let timer = null;
    let seq = 0;
    function place() {
      const r = input.getBoundingClientRect();
      box.style.left = r.left + 'px';
      box.style.top = (r.bottom + 6) + 'px';
      box.style.width = Math.max(r.width, 260) + 'px';
    }
    function hide() {
      box.hidden = true;
      active = -1;
    }
    function paint() {
      box.querySelectorAll('.user-suggest-item').forEach(function (el, i) { el.classList.toggle('is-active', i === active); });
    }
    function pick(u) {
      hide();
      input.value = u.id;
      onPick(u);
    }
    function render() {
      if (!items.length) {
        box.innerHTML = '<div class="user-suggest-empty">No members found</div>';
      } else {
        box.innerHTML = items.map(function (u, i) {
          return '<button type="button" class="user-suggest-item" role="option" data-i="' + i + '"><img src="' + avatarUrl(u.id, u.avatar) + '" alt=""/><span class="user-suggest-names"><strong>' + escapeHtml(u.displayName || u.username) + '</strong><span>@' + escapeHtml(u.username) + (u.bot ? ' · bot' : '') + '</span></span><span class="user-suggest-id">' + escapeHtml(u.id) + '</span></button>';
        }).join('');
        box.querySelectorAll('.user-suggest-item').forEach(function (el) {
          el.addEventListener('mousedown', function (e) {
            e.preventDefault();
            pick(items[Number(el.dataset.i)]);
          });
        });
      }
      place();
      box.hidden = false;
      paint();
    }
    input.addEventListener('input', function () {
      clearTimeout(timer);
      const q = input.value.trim();
      if (!q || /^\d{17,20}$/.test(q)) return hide();
      timer = setTimeout(function () {
        const my = ++seq;
        callAdmin('members.suggest', { query: q }).then(function (d) {
          if (my !== seq || input.value.trim() !== q || document.activeElement !== input) return;
          items = d && d.ok ? d.users || [] : [];
          active = items.length ? 0 : -1;
          render();
        });
      }, 120);
    });
    input.addEventListener('keydown', function (e) {
      if (box.hidden || !items.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
        paint();
      } else if (e.key === 'Enter' && active >= 0) {
        e.preventDefault();
        e.stopImmediatePropagation();
        pick(items[active]);
      } else if (e.key === 'Escape') {
        hide();
      }
    }, true);
    input.addEventListener('blur', function () { setTimeout(hide, 120); });
    window.addEventListener('resize', function () { if (!box.hidden) place(); });
    window.addEventListener('scroll', function () { if (!box.hidden) place(); }, true);
  }
  memberSearchBtn.addEventListener('click', runMemberSearch);
  memberSearchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') runMemberSearch();
  });

  const TICKET_BAN_ROLE_ID = '1373379758150254653';
  function renderMemberCard(m, idPrefix) {
    idPrefix = idPrefix || 'member-';
    const roles = (m.roles || []).map(function (r) {
        return '<span class="pill" style="background:rgba(255,255,255,0.06);color:' + (r.color && r.color !== '#000000' ? r.color : 'var(--muted)') + ';">' + escapeHtml(r.name) + '</span>';
    }).join(' ');
    const protectedTarget = (m.isStaff || m.isBot) && !canPublishContent;
    const modActions = protectedTarget
      ? '<span class="app-card-meta">' + (m.isBot ? 'Bots' : 'Staff members') + ' can only be managed by Management</span>'
      : (
          (m.isStaff && canKickStaff ? '<button class="btn-small danger" data-action="kickStaff" data-id="' + m.id + '">Kick from staff</button>' : '') +
          (m.timedOutUntil ? '<button class="btn-small success" data-action="removeTimeout" data-id="' + m.id + '">Remove timeout</button>' : '<button class="btn-small" data-action="timeout" data-id="' + m.id + '">Timeout</button>') +
          '<button class="btn-small danger" data-action="kick" data-id="' + m.id + '">Kick</button>' +
          (canReviewApplications ? '<button class="btn-small danger" data-action="ban" data-id="' + m.id + '">Ban</button>' : '')
        );
    const hasTicketBan = (m.roles || []).some(function (r) {
        return r.id === TICKET_BAN_ROLE_ID;
    });
    const ticketBanBtn = !m.isBot
      ? (hasTicketBan
          ? '<button class="btn-small success" data-action="ticketUnban" data-id="' + m.id + '">Ticket Unban</button>'
          : '<button class="btn-small danger" data-action="ticketBan" data-id="' + m.id + '">Ticket ban</button>')
      : '';
    const liteBtn = (canPublishContent && !m.isBot) ? '<button class="btn-small" data-lite-id="' + m.id + '" data-lite-name="' + escapeHtml(m.globalName || m.username) + '">Grant Lite</button>' : '';
    const grantMediaBtn = (canPublishContent && !m.isBot) ? '<button class="btn-small" data-grant-media-id="' + m.id + '" data-grant-media-name="' + escapeHtml(m.globalName || m.username) + '">Grant Media</button>' : '';
    const topRoleName = (m.roles || []).length ? m.roles[0].name : 'Unranked';
    const staffBtns = (m.isStaff && canReviewApplications)
      ? '<button class="btn-small" data-calendar-id="' + m.id + '" data-calendar-name="' + escapeHtml(m.globalName || m.username) + '">Activity</button>' +
        '<button class="btn-small danger" data-warn-id="' + m.id + '" data-warn-name="' + escapeHtml(m.globalName || m.username) + '">Warn</button>' +
        '<button class="btn-small" data-promote-id="' + m.id + '" data-promote-name="' + escapeHtml(m.globalName || m.username) + '" data-promote-rank="' + escapeHtml(topRoleName) + '">Promote</button>'
      : '';
    const creatorBtns = (m.isCreator && canPublishContent)
      ? '<button class="btn-small" data-change-code-id="' + m.id + '" data-change-code-name="' + escapeHtml(m.globalName || m.username) + '">Change code</button>' +
        '<button class="btn-small danger" data-delete-creator-id="' + m.id + '" data-delete-creator-name="' + escapeHtml(m.globalName || m.username) + '">Delete creator</button>'
      : '';
    const liteStatus = (m.lite && m.lite.gifted)
      ? '<span>Lite until <strong style="color:var(--success);">' + formatDateTime(Date.parse(m.lite.expiresAt)) + '</strong> (gifted)</span>'
      : (m.hasLiteRole ? '<span>Lite: <strong style="color:var(--success);">purchased</strong></span>' : '');
    const group = function (label, html) {
        return html ? '<div class="mc-group"><span class="mc-group-label">' + label + '</span><div class="mc-group-btns">' + html + '</div></div>' : '';
    };
    const tags = (m.isBot ? '<span class="pill">Bot</span>' : '') +
      (m.timedOutUntil ? '<span class="pill pending">Timed out</span>' : '') + (hasTicketBan ? '<span class="pill denied">Ticket ban</span>' : '');
    return (
      '<div class="app-card member-card-v2" id="' + idPrefix + m.id + '">' +
        '<div class="app-card-head">' +
          '<div class="app-card-user"><img class="app-card-avatar" src="' + avatarUrl(m.id, m.avatar) + '"/><div class="app-card-names"><strong>' + escapeHtml(m.globalName || m.username) + '</strong><span class="app-card-meta">@' + escapeHtml(m.username) + ' · ' + m.id + '</span></div></div>' +
          (tags ? '<div class="app-card-tags">' + tags + '</div>' : '') +
        '</div>' +
        '<div class="app-card-details">' +
          '<span>Joined: <strong>' + formatDateTime(m.joinedAt ? Date.parse(m.joinedAt) : null) + '</strong></span>' +
          (m.timedOutUntil ? '<span>Timed out until: <strong style="color:var(--warning);">' + formatDateTime(Date.parse(m.timedOutUntil)) + '</strong></span>' : '') +
          liteStatus +
        '</div>' +
        (roles ? '<div class="mc-roles">' + roles + '</div>' : '') +
        '<div class="mc-actions">' +
          group('Moderation', modActions + ticketBanBtn) +
          group('Perks', liteBtn + grantMediaBtn) +
          group('Staff', staffBtns) +
          group('Creator', creatorBtns) +
        '</div>' +
      '</div>'
    );
  }

  const MEMBER_ACTION_COPY = {
    kickStaff: { title: 'Kick from staff team', text: 'Removes their STAFF role and highest staff rank.', reason: true },
    timeout: { title: 'Timeout member', text: 'Mutes them for 24 hours.', reason: true },
    removeTimeout: { title: 'Remove timeout', text: 'Lifts their current timeout.', reason: false },
    kick: { title: 'Kick member', text: 'Removes them from the server. They can rejoin with a new invite.', reason: true },
    ban: { title: 'Ban member', text: 'Permanently bans them from the server.', reason: true },
    ticketBan: { title: 'Ticket ban', text: 'Prevents them from opening new tickets.', reason: true },
    ticketUnban: { title: 'Ticket unban', text: 'Allows them to open tickets again.', reason: false }
  };
  function wireMemberActions(m, card, onDone) {
    if (!card) return;
    card.querySelectorAll('button[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const action = btn.dataset.action;
        const copy = MEMBER_ACTION_COPY[action];
        askConfirm(copy.title, copy.text + ' Target: ' + (m.globalName || m.username), { reason: copy.reason }, function (reason) {
          return callAdmin('members.action', {
            targetId: m.id, memberAction: action, reason: reason || undefined,
            durationMs: action === 'timeout' ? 24 * 60 * 60 * 1000 : undefined
          }).then(function (d) {
            if (d && d.ok) {
                showToast('Done.', 'success');
                (onDone || runMemberSearch)();
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    });
    const liteBtn = card.querySelector('button[data-lite-id]');
    if (liteBtn) liteBtn.addEventListener('click', function () {
        openLiteModal(liteBtn.dataset.liteId, liteBtn.dataset.liteName, onDone);
    });
    const grantMediaBtn = card.querySelector('button[data-grant-media-id]');
    if (grantMediaBtn) grantMediaBtn.addEventListener('click', function () {
        openGrantMediaModal(grantMediaBtn.dataset.grantMediaId, grantMediaBtn.dataset.grantMediaName, onDone);
    });
    const calendarBtn = card.querySelector('button[data-calendar-id]');
    if (calendarBtn) calendarBtn.addEventListener('click', function () {
        openStaffCalendar(calendarBtn.dataset.calendarId, calendarBtn.dataset.calendarName);
    });
    const warnBtn = card.querySelector('button[data-warn-id]');
    if (warnBtn) warnBtn.addEventListener('click', function () {
        openWarnModal(warnBtn.dataset.warnId, warnBtn.dataset.warnName);
    });
    const promoteBtn = card.querySelector('button[data-promote-id]');
    if (promoteBtn) promoteBtn.addEventListener('click', function () {
        openPromoteModal(promoteBtn.dataset.promoteId, promoteBtn.dataset.promoteName, promoteBtn.dataset.promoteRank);
    });
    const changeCodeBtn = card.querySelector('button[data-change-code-id]');
    if (changeCodeBtn) changeCodeBtn.addEventListener('click', function () {
        openChangeCodeModal(changeCodeBtn.dataset.changeCodeId, changeCodeBtn.dataset.changeCodeName);
    });
    const deleteCreatorBtn = card.querySelector('button[data-delete-creator-id]');
    if (deleteCreatorBtn) {
      deleteCreatorBtn.addEventListener('click', function () {
        const targetId = deleteCreatorBtn.dataset.deleteCreatorId, name = deleteCreatorBtn.dataset.deleteCreatorName;
        askConfirm('Delete ' + name + ' as a creator?', 'Deletes their Whop discount code, removes their Media/Partner/Partner+ role, and removes them from the Partners sheet. This cannot be undone.', {}, function () {
          return callAdmin('staff.deleteCreator', { targetId: targetId }).then(function (d) {
            if (d && d.ok) {
                showToast('Creator deleted.', 'success');
                (onDone || runMemberSearch)();
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    }
  }

  function userLink(id, label) {
    if (!id) return escapeHtml(label || '—');
    return '<span class="user-link" data-user-id="' + escapeHtml(id) + '">' + escapeHtml(label || id) + '</span>';
  }

  function renderNonMemberCard(u) {
    const name = u.globalName || u.username || u.id;
    return '<div class="member-card nonmember-card"><div class="app-card-head"><div class="app-card-user"><img class="app-card-avatar" src="' + avatarUrl(u.id, u.avatar) + '" alt=""/>' +
      '<span>' + escapeHtml(name) + '</span></div><span class="pill pending">not in the server</span></div>' +
      '<div class="lb-sub nonmember-line">@' + escapeHtml(u.username || '') + ' · <span class="mono">' + escapeHtml(u.id) + '</span>' + (u.bot ? ' · bot' : '') + '</div>' +
      (u.createdAt ? '<div class="lb-sub nonmember-line">Discord account created ' + escapeHtml(formatDateTime(u.createdAt)) + '</div>' : '') +
      '<div class="lb-sub nonmember-line">This user is not a member of the Discord server, so roles and moderation actions are unavailable.</div></div>';
  }

  const memberModal = document.getElementById('memberModal');
  const memberModalBody = document.getElementById('memberModalBody');
  function openMemberModal(userId) {
    memberModalBody.innerHTML = '<p style="color:var(--muted);font-size:13px;padding:6px 0;">Loading…</p>';
    memberModal.classList.add('active');
    callAdmin('members.search', { query: userId }).then(function (d) {
      if (d && d.ok && !d.members.length && d.user) {
        memberModalBody.innerHTML = renderNonMemberCard(d.user);
        return;
      }
      if (!d || !d.ok || !d.members.length) {
        memberModalBody.innerHTML = '<p style="color:var(--danger);font-size:13px;padding:6px 0;">Member not found — they may have left the server.</p>';
        return;
      }
      const m = d.members[0];
      memberModalBody.innerHTML = renderMemberCard(m, 'modal-member-');
      wireMemberActions(m, document.getElementById('modal-member-' + m.id), function () {
          openMemberModal(userId);
      });
    });
  }
  document.addEventListener('click', function (e) {
    const link = e.target.closest('.user-link');
    if (link && link.dataset.userId) openMemberModal(link.dataset.userId);
  });
  document.getElementById('memberModalCloseBtn').addEventListener('click', function () {
      memberModal.classList.remove('active');
  });
  memberModal.addEventListener('click', function (e) {
      if (e.target === memberModal) memberModal.classList.remove('active');
  });

  const globalSearchModal = document.getElementById('globalSearchModal');
  const globalSearchInput = document.getElementById('globalSearchInput');
  const globalSearchResults = document.getElementById('globalSearchResults');
  const GLOBAL_SEARCH_HINT = '<p style="color:var(--muted);font-size:13px;">Search by username, Discord ID, or creator code.</p>';
  let globalSearchSeq = 0;
  let globalSearchTimer = null;
  function openGlobalSearch() {
    globalSearchModal.classList.add('active');
    globalSearchInput.value = '';
    globalSearchResults.innerHTML = GLOBAL_SEARCH_HINT;
    setTimeout(function () {
        globalSearchInput.focus();
    }, 50);
  }
  function closeGlobalSearch() {
      globalSearchModal.classList.remove('active');
  }
  document.getElementById('globalSearchBtn').addEventListener('click', openGlobalSearch);
  globalSearchModal.addEventListener('click', function (e) {
      if (e.target === globalSearchModal) closeGlobalSearch();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && globalSearchModal.classList.contains('active')) closeGlobalSearch();
  });
  function renderGlobalSearchResults(members, creators) {
    if (!members.length && !creators.length) {
        globalSearchResults.innerHTML = '<p style="color:var(--muted);font-size:13px;">No matches.</p>';
        return;
    }
    let html = '';
    if (members.length) {
      html += '<div class="global-search-group-label">Members</div>' + members.map(function (m) {
        return '<div class="global-search-row" data-user-id="' + escapeHtml(m.id) + '">' +
          '<img class="lb-avatar" src="' + avatarUrl(m.id, m.avatar) + '"/>' +
          '<span class="lb-name">' + escapeHtml(m.globalName || m.username) + '</span>' +
          '<span class="app-card-meta">@' + escapeHtml(m.username) + '</span>' +
          (m.isStaff ? '<span class="pill">staff</span>' : '') +
        '</div>';
      }).join('');
    }
    if (creators.length) {
      html += '<div class="global-search-group-label">Creators</div>' + creators.map(function (c) {
        return '<div class="global-search-row" data-user-id="' + escapeHtml(c.id) + '">' +
          '<img class="lb-avatar" src="' + avatarUrl(c.id, c.avatar) + '"/>' +
          '<span class="lb-name">' + escapeHtml(c.globalName || c.username) + '</span>' +
          (c.code ? '<span class="pill">' + escapeHtml(c.code) + '</span>' : '') +
        '</div>';
      }).join('');
    }
    globalSearchResults.innerHTML = html;
    globalSearchResults.querySelectorAll('.global-search-row[data-user-id]').forEach(function (row) {
      row.addEventListener('click', function () {
          closeGlobalSearch();
          openMemberModal(row.dataset.userId);
      });
    });
  }
  function runGlobalSearch() {
    const query = globalSearchInput.value.trim();
    if (!query) return;
    const mySeq = ++globalSearchSeq;
    callAdmin('search.global', { query: query }).then(function (d) {
      if (mySeq !== globalSearchSeq) return;
      if (!d || !d.ok) {
          globalSearchResults.innerHTML = '<p style="color:var(--danger);font-size:13px;">Search failed.</p>';
          return;
      }
      renderGlobalSearchResults(d.members || [], d.creators || []);
    });
  }
  globalSearchInput.addEventListener('input', function () {
    clearTimeout(globalSearchTimer);
    if (!globalSearchInput.value.trim()) {
        globalSearchResults.innerHTML = GLOBAL_SEARCH_HINT;
        return;
    }
    globalSearchResults.innerHTML = '<p style="color:var(--muted);font-size:13px;">Searching…</p>';
    globalSearchTimer = setTimeout(runGlobalSearch, 300);
  });

  const liteModal = document.getElementById('liteModal');
  const liteCalGrid = document.getElementById('liteCalGrid');
  const liteCalLabel = document.getElementById('liteCalLabel');
  const liteSelectionSummary = document.getElementById('liteSelectionSummary');
  const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let liteTargetId = null;
  let liteOnDone = null;
  let liteCalMonth = null;
  let liteSelectedEnd = null;

  function localDateKey(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function startOfToday() {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      return d;
  }

  function renderLiteCalendar() {
    const today = startOfToday();
    const year = liteCalMonth.getFullYear(), month = liteCalMonth.getMonth();
    liteCalLabel.textContent = MONTH_NAMES[month] + ' ' + year;
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    let html = '';
    for (let i = 0; i < startOffset; i++) html += '<div class="lite-cal-day empty"></div>';
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      const isPast = d < today;
      const inRange = liteSelectedEnd && d >= today && d <= liteSelectedEnd;
      const isEnd = liteSelectedEnd && localDateKey(d) === localDateKey(liteSelectedEnd);
      const cls = 'lite-cal-day' + (isPast ? ' past' : '') + (inRange ? ' in-range' : '') + (isEnd ? ' range-end' : '');
      html += '<div class="' + cls + '" data-date="' + localDateKey(d) + '">' + day + '</div>';
    }
    liteCalGrid.innerHTML = html;
    liteCalGrid.querySelectorAll('.lite-cal-day[data-date]').forEach(function (el) {
      el.addEventListener('click', function () {
        const parts = el.dataset.date.split('-');
        liteSelectedEnd = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        renderLiteCalendar();
        updateLiteSummary();
      });
    });
  }
  function updateLiteSummary() {
    if (!liteSelectedEnd) {
        liteSelectionSummary.textContent = 'No days selected.';
        return;
    }
    const today = startOfToday();
    const days = Math.round((liteSelectedEnd - today) / 86400000) + 1;
    liteSelectionSummary.textContent = days + ' day' + (days === 1 ? '' : 's') + ' selected (through ' + liteSelectedEnd.toLocaleDateString() + ').';
  }
  document.getElementById('liteCalPrevBtn').addEventListener('click', function () {
    liteCalMonth.setMonth(liteCalMonth.getMonth() - 1);
    renderLiteCalendar();
  });
  document.getElementById('liteCalNextBtn').addEventListener('click', function () {
    liteCalMonth.setMonth(liteCalMonth.getMonth() + 1);
    renderLiteCalendar();
  });

  function openLiteModal(userId, name, onDone) {
    liteTargetId = userId;
    liteOnDone = onDone;
    liteSelectedEnd = null;
    liteCalMonth = new Date();
    liteCalMonth.setDate(1);
    document.getElementById('liteModalName').textContent = name;
    renderLiteCalendar();
    updateLiteSummary();
    liteModal.classList.add('active');
  }
  document.getElementById('liteModalCancelBtn').addEventListener('click', function () {
      liteModal.classList.remove('active');
  });
  liteModal.addEventListener('click', function (e) {
      if (e.target === liteModal) liteModal.classList.remove('active');
  });
  document.getElementById('liteModalGrantBtn').addEventListener('click', function () {
    if (!liteSelectedEnd || !liteTargetId) {
        showToast('Pick a day first.', 'error');
        return;
    }
    const days = Math.round((liteSelectedEnd - startOfToday()) / 86400000) + 1;
    const btn = document.getElementById('liteModalGrantBtn');
    setBtnLoading(btn, true);
    callAdmin('members.grantLite', { targetId: liteTargetId, days: days, source: 'gift' }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast('Lite granted for ' + days + ' day(s).', 'success');
        liteModal.classList.remove('active');
        if (liteOnDone) liteOnDone();
      } else {
        showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
      }
    });
  });
  const grantMediaModal = document.getElementById('grantMediaModal');
  let grantMediaTargetId = null, grantMediaOnDone = null;
  function openGrantMediaModal(userId, name, onDone) {
    grantMediaTargetId = userId;
    grantMediaOnDone = onDone;
    document.getElementById('grantMediaModalName').textContent = name;
    document.getElementById('grantMediaCodeInput').value = '';
    document.getElementById('grantMediaError').style.display = 'none';
    grantMediaModal.classList.add('active');
  }
  document.getElementById('grantMediaCancelBtn').addEventListener('click', function () {
      grantMediaModal.classList.remove('active');
  });
  grantMediaModal.addEventListener('click', function (e) {
      if (e.target === grantMediaModal) grantMediaModal.classList.remove('active');
  });
  document.getElementById('grantMediaSubmitBtn').addEventListener('click', function () {
    const code = document.getElementById('grantMediaCodeInput').value.trim();
    const errEl = document.getElementById('grantMediaError');
    if (!code || code.length < 3) {
      errEl.textContent = 'Enter a code (at least 3 characters).';
      errEl.style.display = '';
      return;
    }
    if (!grantMediaTargetId) return;
    const btn = document.getElementById('grantMediaSubmitBtn');
    setBtnLoading(btn, true);
    callAdmin('staff.grantMedia', { targetId: grantMediaTargetId, code: code }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast('Granted Media with code ' + d.code + '.', 'success');
        grantMediaModal.classList.remove('active');
        if (grantMediaOnDone) grantMediaOnDone();
      } else {
        errEl.textContent = 'Failed: ' + (d && d.error || 'unknown error');
        errEl.style.display = '';
      }
    });
  });

  const LB_PAGE_SIZE = 10;
  const lbData = { mostActive: [], playtime: [], staffLeaderboard: [] };
  const lbExpanded = { mostActive: false, playtime: false, staffLeaderboard: false };

  function renderMostActiveTable() {
    const rows = lbData.mostActive.slice(0, lbExpanded.mostActive ? undefined : LB_PAGE_SIZE).map(function (a, i) {
      return '<tr><td class="mono">#' + (i + 1) + '</td><td><span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(a.userId, a.avatar) + '"/>' + userLink(a.userId, a.username || a.userId) + '</span></td><td class="mono">' + a.messageCount + '</td></tr>';
    }).join('') || emptyRow(3, 'No chat activity recorded this week yet.');
    document.getElementById('mostActiveTable').innerHTML =
      '<thead><tr><th>#</th><th>Member</th><th>Messages</th></tr></thead><tbody>' + rows + '</tbody>';
  }
  function renderPlaytimeTable() {
    const rows = lbData.playtime.slice(0, lbExpanded.playtime ? undefined : LB_PAGE_SIZE).map(function (p, i) {
      return '<tr><td class="mono">#' + (i + 1) + '</td><td>' + escapeHtml(p.username) + (p.isLite ? ' <span class="pill accepted" style="margin-left:6px;">LITE</span>' : '') + '</td><td class="mono">' + formatDuration(p.ms) + '</td></tr>';
    }).join('') || emptyRow(3, 'No playtime recorded yet this month.');
    document.getElementById('playtimeTable').innerHTML =
      '<thead><tr><th>#</th><th>Player</th><th>Playtime</th></tr></thead><tbody>' + rows + '</tbody>';
  }
  function renderStaffLeaderboardTable() {
    const rows = lbData.staffLeaderboard.slice(0, lbExpanded.staffLeaderboard ? undefined : LB_PAGE_SIZE).map(function (s, i) {
      return '<tr><td class="mono">#' + (i + 1) + '</td><td><span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(s.userId, s.avatar) + '"/>' + userLink(s.userId, s.username || s.userId) + '</span></td><td class="mono">' + s.solvedTickets + '</td><td class="mono">' + s.totalClaims + '</td><td class="mono">' + formatDuration(s.totalResolutionMs) + '</td></tr>';
    }).join('') || emptyRow(5, 'No staff activity recorded yet.');
    document.getElementById('staffLeaderboardTable').innerHTML =
      '<thead><tr><th>#</th><th>Member</th><th>Solved</th><th>Claims</th><th>Avg. handling</th></tr></thead><tbody>' + rows + '</tbody>';
  }
  const LB_RENDERERS = { mostActive: renderMostActiveTable, playtime: renderPlaytimeTable, staffLeaderboard: renderStaffLeaderboardTable };
  document.querySelectorAll('.lb-more-btn[data-lb]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      const key = btn.dataset.lb;
      lbExpanded[key] = !lbExpanded[key];
      btn.textContent = lbExpanded[key] ? 'Show less' : 'Show more';
      LB_RENDERERS[key]();
    });
  });
  function loadLeaderboard() {
    return callAdmin('leaderboard').then(function (d) {
      if (!d || !d.ok) return;
      lbData.mostActive = d.mostActive || [];
      lbData.playtime = d.monthly || [];
      lbData.staffLeaderboard = d.staffLeaderboard || [];
      renderMostActiveTable();
      renderPlaytimeTable();
      renderStaffLeaderboardTable();
    });
  }
  function readableRankColor(hex) {
    if (!hex) return '#6b8fa8';
    const h = hex.replace('#', '');
    if (h.length !== 6) return hex;
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return luminance < 0.25 ? '#6b8fa8' : hex;
  }

  let lastStaffList = [];
  let staffSortDir = 'desc';
  let staffSortMode = 'activity';
  const STAFF_SORT_KEYS = {
    activity: function (s) {
        return s.weeklyMessages || 0;
    },
    rank: function (s) {
        return s.rankIndex != null ? s.rankIndex : -1;
    }
  };
  function renderStaffTable(list) {
    const keyFn = STAFF_SORT_KEYS[staffSortMode] || STAFF_SORT_KEYS.activity;
    const sorted = list.slice().sort(function (a, b) {
      const diff = keyFn(b) - keyFn(a);
      return staffSortDir === 'asc' ? -diff : diff;
    });
    const rows = sorted.map(function (s) {
      const color = readableRankColor(s.rankColor);
      const rankPill = s.rank ? '<span class="pill" style="background:' + color + '1a;color:' + color + ';">' + escapeHtml(s.rank) + '</span>' : '—';
      const actions = canReviewApplications
        ? '<button class="btn-small" data-calendar-id="' + s.id + '" data-calendar-name="' + escapeHtml(s.tag) + '">Activity</button> ' +
          '<button class="btn-small danger" data-warn-id="' + s.id + '" data-warn-name="' + escapeHtml(s.tag) + '">Warn</button> ' +
          '<button class="btn-small" data-promote-id="' + s.id + '" data-promote-name="' + escapeHtml(s.tag) + '" data-promote-rank="' + escapeHtml(s.rank || 'Unranked') + '">Promote</button>' +
          (canKickStaff ? ' <button class="btn-small danger" data-kick-id="' + s.id + '" data-kick-name="' + escapeHtml(s.tag) + '">Kick</button>' : '')
        : '';
      const streak = (s.currentStreak || 0) > 0 ? '<span class="streak-icon">' + STREAK_FIRE_SVG + '</span>' + s.currentStreak : '—';
      const atLimit = s.claimLimit != null && (s.activeClaims || 0) >= s.claimLimit;
      const activeClaimsCell = '<span class="pill' + (atLimit ? ' pending' : '') + '">' + (s.activeClaims || 0) + ' / ' + (s.claimLimit == null ? '∞' : s.claimLimit) + '</span>';
      return '<tr><td><span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(s.id, s.avatar) + '"/>' + userLink(s.id, s.tag) + '</span></td><td>' + rankPill + '</td><td class="mono">' + s.solvedTickets + '</td><td class="mono">' + s.totalClaims + '</td><td>' + activeClaimsCell + '</td><td class="mono">' + s.unclaimedTickets + '</td><td class="mono">' + streak + '</td><td class="mono">' + (s.reviewCount || 0) + '</td><td class="mono">' + (s.weeklyMessages || 0) + '</td><td>' + actions + '</td></tr>';
    }).join('') || emptyRow(10, 'No staff members found.');
    const table = document.getElementById('staffTable');
    table.innerHTML =
      '<thead><tr><th>Member</th><th>Rank</th><th>Solved</th><th>Claims</th><th>Active</th><th>Unclaimed</th><th>Streak</th><th>Reviews</th><th>Messages (7d)</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
    table.querySelectorAll('button[data-calendar-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
          openStaffCalendar(btn.dataset.calendarId, btn.dataset.calendarName);
      });
    });
    table.querySelectorAll('button[data-promote-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
          openPromoteModal(btn.dataset.promoteId, btn.dataset.promoteName, btn.dataset.promoteRank);
      });
    });
    table.querySelectorAll('button[data-warn-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openWarnModal(btn.dataset.warnId, btn.dataset.warnName);
      });
    });
    table.querySelectorAll('button[data-kick-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.dataset.kickId, name = btn.dataset.kickName;
        askConfirm('Kick from staff team?', 'Removes the STAFF role and highest staff rank from ' + name + '.', { reason: true }, function (reason) {
          return callAdmin('members.action', { targetId: id, memberAction: 'kickStaff', reason: reason || undefined }).then(function (d) {
            if (d && d.ok) {
                showToast('Kicked from staff team.', 'success');
                loadStaff();
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    });
  }
  const staffSortToggle = document.getElementById('staffSortToggle');
  if (staffSortToggle) {
    staffSortToggle.addEventListener('click', function () {
      staffSortDir = staffSortDir === 'desc' ? 'asc' : 'desc';
      staffSortToggle.dataset.dir = staffSortDir;
      staffSortToggle.innerHTML = (staffSortDir === 'desc' ? 'Highest first' : 'Lowest first') + ' <span class="sort-arrow">↓</span>';
      renderStaffTable(lastStaffList);
    });
  }
  document.querySelectorAll('#staffSortMode .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#staffSortMode .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      staffSortMode = btn.dataset.sort;
      renderStaffTable(lastStaffList);
    });
  });
  function renderClaimLimits(d) {
    document.getElementById('claimLimitsFields').innerHTML = (d.ranks || []).map(function (r) {
      return '<div class="form-field"><label>' + escapeHtml(r.name) + '</label><input type="number" class="text-input claim-limit-input" data-rank="' + escapeHtml(r.key) + '" min="1" max="50" step="1" value="' + escapeHtml(String(d.limits[r.key] != null ? d.limits[r.key] : '')) + '"/></div>';
    }).join('');
    document.getElementById('claimLimitsEnabled').checked = d.enabled !== false;
    const statusEl = document.getElementById('claimLimitsStatus');
    let state, cls;
    if (!d.enabled) {
        state = 'Off — nobody is limited.';
        cls = 'off';
    }
    else if (d.pausedUntil) {
        state = 'Paused until ' + formatDateTime(d.pausedUntil) + ' (' + formatRelative(d.pausedUntil) + ')' + (d.pausedByName || d.pausedBy ? ' by ' + (d.pausedByName || d.pausedBy) : '') + ' — limits come back automatically.';
        cls = 'paused';
    }
    else {
        state = 'Active — ' + (d.ranks || []).map(function (r) {
            return r.name + ' ' + d.limits[r.key];
        }).join(' · ');
        cls = 'active';
    }
    statusEl.className = 'scamfilter-status ' + cls;
    statusEl.textContent = state;
    document.getElementById('claimLimitsResumeBtn').style.display = d.pausedUntil ? '' : 'none';
    document.getElementById('claimLimitsPauseBtn').style.display = d.pausedUntil ? 'none' : '';
  }
  function claimLimitsPayload() {
    const limits = {};
    document.querySelectorAll('#claimLimitsFields .claim-limit-input').forEach(function (el) {
        limits[el.dataset.rank] = parseInt(el.value, 10);
    });
    return { limits: limits, enabled: document.getElementById('claimLimitsEnabled').checked };
  }
  function loadClaimLimits() {
    if (!canReviewApplications) return Promise.resolve();
    return callAdmin('claimLimits.overview').then(function (d) {
      if (d && d.ok) renderClaimLimits(d);
      else if (d && d.error) showToast('Could not load claim limits: ' + d.error, 'error');
    });
  }
  function submitClaimLimits(extra, okMessage, btn) {
    if (btn) setBtnLoading(btn, true);
    return callAdmin('claimLimits.update', Object.assign(claimLimitsPayload(), extra || {})).then(function (d) {
      if (btn) setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast(okMessage, 'success');
          renderClaimLimits(d);
          loadStaff();
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  }
  document.getElementById('claimLimitsSaveBtn').addEventListener('click', function () {
    const values = Object.values(claimLimitsPayload().limits);
    if (values.some(function (v) {
        return !Number.isInteger(v) || v < 1 || v > 50;
    })) {
        showToast('Limits must be whole numbers between 1 and 50.', 'error');
        return;
    }
    submitClaimLimits({}, 'Claim limits saved.', document.getElementById('claimLimitsSaveBtn'));
  });
  document.getElementById('claimLimitsPauseBtn').addEventListener('click', function () {
    const hours = parseInt(document.getElementById('claimLimitsPauseHours').value, 10);
    askConfirm('Pause claim limits?', 'Every staff rank can claim without a limit for the next ' + hours + ' hour' + (hours === 1 ? '' : 's') + '.', { tone: 'primary', okLabel: 'Pause' }, function () {
      submitClaimLimits({ pauseHours: hours }, 'Claim limits paused for ' + hours + ' h.');
    });
  });
  document.getElementById('claimLimitsResumeBtn').addEventListener('click', function () {
    submitClaimLimits({ resume: true }, 'Claim limits are active again.');
  });

  function loadStaff() {
    loadClaimLimits();
    return callAdmin('staff.list').then(function (d) {
      if (!d || !d.ok) return;
      lastStaffList = d.staff;
      renderStaffTable(lastStaffList);
    });
  }

  const EXCUSE_STATUS_META = {
    excused: { cls: 'accepted', label: 'Excused' },
    pending: { cls: 'pending', label: 'Pending review' },
    none: { cls: 'denied', label: 'No excuse' },
    active: { cls: 'auto', label: 'Active' }
  };
  let currentStaffActivityFilter = 'inactive';
  document.querySelectorAll('#staffActivityFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#staffActivityFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentStaffActivityFilter = btn.dataset.filter;
      loadStaffActivity(currentStaffActivityFilter);
    });
  });
  function renderStaffActivityTable(list, filter) {
    const rows = list
      .filter(function (s) {
          return filter === 'all' || s.daysSinceLastActive >= 2;
      })
      .map(function (s) {
        const color = readableRankColor(s.rankColor);
        const rankPill = s.rank ? '<span class="pill" style="background:' + color + '1a;color:' + color + ';">' + escapeHtml(s.rank) + '</span>' : '—';
        const meta = EXCUSE_STATUS_META[s.excuseStatus] || EXCUSE_STATUS_META.none;
        const excusePill = '<span class="pill ' + meta.cls + '">' + meta.label + '</span>';
        const inactiveLabel = s.daysSinceLastActive <= 0 ? 'Active today' : s.daysSinceLastActive + 'd';
        const warnsLabel = s.activeWarnsCount > 0 ? '<span style="color:var(--danger);">' + s.activeWarnsCount + '</span>' : '0';
        const actions =
          '<button class="btn-small" data-calendar-id="' + s.id + '" data-calendar-name="' + escapeHtml(s.tag) + '">Activity</button> ' +
          '<button class="btn-small danger" data-warn-id="' + s.id + '" data-warn-name="' + escapeHtml(s.tag) + '">Warn</button>';
        return '<tr><td><span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(s.id, s.avatar) + '"/>' + userLink(s.id, s.tag) + '</span></td><td>' + rankPill + '</td><td class="mono">' + inactiveLabel + '</td><td>' + excusePill + '</td><td class="mono">' + warnsLabel + '</td><td>' + actions + '</td></tr>';
      }).join('') || emptyRow(6, filter === 'all' ? 'No staff members found.' : "No one's flagged inactive right now.");
    const table = document.getElementById('staffActivityTable');
    table.innerHTML =
      '<thead><tr><th>Member</th><th>Rank</th><th>Inactive for</th><th>Excuse</th><th>Warns</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
    table.querySelectorAll('button[data-calendar-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
          openStaffCalendar(btn.dataset.calendarId, btn.dataset.calendarName);
      });
    });
    table.querySelectorAll('button[data-warn-id]').forEach(function (btn) {
      btn.addEventListener('click', function () {
          openWarnModal(btn.dataset.warnId, btn.dataset.warnName);
      });
    });
  }
  function loadStaffActivity(filter) {
    return callAdmin('staff.activity').then(function (d) {
      if (!d || !d.ok) return;
      lastStaffActivityList = d.activity;
      renderStaffActivityTable(lastStaffActivityList, filter);
    });
  }
  let lastStaffActivityList = [];

  function renderExcuseDetailBox(boxId, excuse) {
    const box = document.getElementById(boxId);
    box.style.display = '';
    box.innerHTML =
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:8px;"><strong>Excuse</strong><span class="pill ' + excusePillClass(excuse.status) + '">' + escapeHtml(excuse.status) + '</span><span class="app-card-meta" style="margin-left:auto;">' + formatRelative(excuse.submittedAt) + '</span></div>' +
      '<div style="font-size:13px;color:var(--text);">' + escapeHtml(excuse.reason) + '</div>';
  }
  const EXCUSES_HISTORY_CAP = 4;
  function renderExcusesHistoryList(listId, moreBtnId, excuses, onItemClick) {
    const list = document.getElementById(listId);
    const moreBtn = moreBtnId ? document.getElementById(moreBtnId) : null;
    if (!excuses.length) {
      list.innerHTML = '<div class="calendar-excuses-empty">No excuses submitted yet.</div>';
      if (moreBtn) moreBtn.style.display = 'none';
      return;
    }
    const shown = excuses.slice(0, EXCUSES_HISTORY_CAP);
    list.innerHTML = shown.map(function (e, i) {
      const pending = (e.status || 'pending') === 'pending';
      return '<div class="calendar-excuse-item' + (pending ? ' pending' : '') + '" data-excuse-index="' + i + '">' +
        '<div class="calendar-excuse-item-head"><span class="pill ' + excusePillClass(e.status) + '">' + escapeHtml(e.status || 'pending') + '</span></div>' +
        '<div class="calendar-excuse-item-reason">' + escapeHtml(e.reason || '') + '</div>' +
        '<div class="calendar-excuse-item-meta">' + formatRelative(e.submittedAt) + '</div>' +
      '</div>';
    }).join('');
    list.querySelectorAll('.calendar-excuse-item').forEach(function (el) {
      el.addEventListener('click', function () {
          onItemClick(shown[parseInt(el.dataset.excuseIndex, 10)]);
      });
    });
    if (moreBtn) moreBtn.style.display = excuses.length > EXCUSES_HISTORY_CAP ? '' : 'none';
  }

  const calendarModal = document.getElementById('calendarModal');
  let currentCalendarTargetId = null, currentCalendarTargetName = null;
  function openStaffCalendar(userId, name) {
    currentCalendarTargetId = userId;
    currentCalendarTargetName = name;
    document.getElementById('calendarModalName').textContent = name;
    document.getElementById('calendarModalGrid').innerHTML = '';
    document.getElementById('calendarModalWarnings').innerHTML = '';
    document.getElementById('calendarModalStats').innerHTML = '';
    document.getElementById('calendarModalExcuses').innerHTML = '';
    document.getElementById('calendarModalExcuseDetail').style.display = 'none';
    calendarModal.classList.add('active');
    callAdmin('staff.calendar', { targetId: userId, days: 30 }).then(function (d) {
      if (!d || !d.ok) return;
      if (d.stats) {
        renderStatGrid('calendarModalStats', [
          [d.stats.messagesToday, 'Messages today'],
          [d.stats.weeklyMessages, 'Messages this week'],
          [d.stats.solvedTickets, 'Solved tickets'],
          [d.stats.totalClaims, 'Total claims'],
          [d.stats.unclaimedTickets, 'Unclaims'],
          [d.stats.currentStreak, 'Current streak'],
          [d.stats.peakStreak, 'Peak streak'],
          [d.stats.reviewCount, 'Reviews']
        ]);
      }
      renderActivityCalendar('calendarModalGrid', d.calendar || [], {
        excuseDays: d.excuseDays || {},
        joinedDate: d.joinedStaffAt, kickedDate: d.kickedAt,
        onExcuseClick: function (excuse) {
            renderExcuseDetailBox('calendarModalExcuseDetail', excuse);
        }
      });
      renderExcusesHistoryList('calendarModalExcuses', 'calendarModalExcusesMoreBtn', d.excuses || [], function (excuse) {
        renderExcuseDetailBox('calendarModalExcuseDetail', excuse);
      });
      const warnings = d.warnings || [];
      document.getElementById('calendarModalWarnings').innerHTML = warnings.length
        ? '<div class="panel-sub" style="margin-bottom:8px;">' + warnings.length + ' warning(s)</div>' + warnings.map(function (w) {
            return '<div class="app-card"><div class="app-card-details"><span>' + formatDateTime(w.warnedAt) + ' by <strong>' + escapeHtml(w.warnedByUsername || w.warnedBy) + '</strong></span></div><div class="app-card-a" style="margin-top:8px;">' + escapeHtml(w.reason) + '</div></div>';
          }).join('')
        : '';
    });
  }
  document.getElementById('calendarModalCloseBtn').addEventListener('click', function () {
      calendarModal.classList.remove('active');
  });
  document.getElementById('calendarModalExcusesMoreBtn').addEventListener('click', function () {
      calendarModal.classList.remove('active');
  });

  const fullActivityModal = document.getElementById('fullActivityModal');
  const FULL_ACTIVITY_DAYS = 90;
  function openFullActivityModal(userId, name) {
    document.getElementById('fullActivityModalName').textContent = name;
    document.getElementById('fullActivityModalGrid').innerHTML = '';
    document.getElementById('fullActivityModalWarnings').innerHTML = '';
    document.getElementById('fullActivityModalStats').innerHTML = '';
    document.getElementById('fullActivityModalExcuseDetail').style.display = 'none';
    fullActivityModal.classList.add('active');
    callAdmin('staff.calendar', { targetId: userId, days: FULL_ACTIVITY_DAYS }).then(function (d) {
      if (!d || !d.ok) return;
      if (d.stats) {
        renderStatGrid('fullActivityModalStats', [
          [d.stats.messagesToday, 'Messages today'],
          [d.stats.weeklyMessages, 'Messages this week'],
          [d.stats.solvedTickets, 'Solved tickets'],
          [d.stats.totalClaims, 'Total claims'],
          [d.stats.unclaimedTickets, 'Unclaims'],
          [d.stats.currentStreak, 'Current streak'],
          [d.stats.peakStreak, 'Peak streak'],
          [d.stats.reviewCount, 'Reviews']
        ]);
      }
      renderActivityCalendar('fullActivityModalGrid', d.calendar || [], {
        excuseDays: d.excuseDays || {},
        joinedDate: d.joinedStaffAt, kickedDate: d.kickedAt,
        onExcuseClick: function (excuse) {
            renderExcuseDetailBox('fullActivityModalExcuseDetail', excuse);
        }
      });
      const warnings = d.warnings || [];
      document.getElementById('fullActivityModalWarnings').innerHTML = warnings.length
        ? '<div class="panel-sub" style="margin-bottom:8px;">' + warnings.length + ' warning(s)</div>' + warnings.map(function (w) {
            return '<div class="app-card"><div class="app-card-details"><span>' + formatDateTime(w.warnedAt) + ' by <strong>' + escapeHtml(w.warnedByUsername || w.warnedBy) + '</strong></span></div><div class="app-card-a" style="margin-top:8px;">' + escapeHtml(w.reason) + '</div></div>';
          }).join('')
        : '';
    });
  }
  document.getElementById('calendarModalFullBtn').addEventListener('click', function () {
    calendarModal.classList.remove('active');
    openFullActivityModal(currentCalendarTargetId, currentCalendarTargetName);
  });
  document.getElementById('fullActivityModalCloseBtn').addEventListener('click', function () {
      fullActivityModal.classList.remove('active');
  });
  fullActivityModal.addEventListener('click', function (e) {
      if (e.target === fullActivityModal) fullActivityModal.classList.remove('active');
  });
  calendarModal.addEventListener('click', function (e) {
      if (e.target === calendarModal) calendarModal.classList.remove('active');
  });

  const promoteModal = document.getElementById('promoteModal');
  let currentPromoteTargetId = null;
  function openPromoteModal(userId, name, rank) {
    currentPromoteTargetId = userId;
    document.getElementById('promoteTargetName').textContent = name;
    document.getElementById('promoteTargetPath').textContent = 'Current rank: ' + rank;
    document.getElementById('promoteReasonInput').value = '';
    promoteModal.classList.add('active');
  }
  document.getElementById('promoteCancelBtn').addEventListener('click', function () {
      promoteModal.classList.remove('active');
  });
  promoteModal.addEventListener('click', function (e) {
      if (e.target === promoteModal) promoteModal.classList.remove('active');
  });
  document.getElementById('promoteSubmitBtn').addEventListener('click', function () {
    const reason = document.getElementById('promoteReasonInput').value.trim();
    if (!reason || !currentPromoteTargetId) {
        showToast('Please write a reason.', 'error');
        return;
    }
    const btn = document.getElementById('promoteSubmitBtn');
    setBtnLoading(btn, true);
    callAdmin('staff.promote', { targetId: currentPromoteTargetId, reason: reason }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast('Promoted to ' + d.newRank + '.', 'success');
        promoteModal.classList.remove('active');
        loadStaff();
      } else {
        showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
      }
    });
  });

  const warnModal = document.getElementById('warnModal');
  let currentWarnTargetId = null;
  function openWarnModal(userId, name) {
    currentWarnTargetId = userId;
    document.getElementById('warnTargetName').textContent = name;
    document.getElementById('warnReasonInput').value = '';
    document.getElementById('warnDurationInput').value = '';
    document.getElementById('warnInactivityInput').checked = false;
    warnModal.classList.add('active');
  }
  document.getElementById('warnCancelBtn').addEventListener('click', function () {
      warnModal.classList.remove('active');
  });
  warnModal.addEventListener('click', function (e) {
      if (e.target === warnModal) warnModal.classList.remove('active');
  });
  document.getElementById('warnSubmitBtn').addEventListener('click', function () {
    const reason = document.getElementById('warnReasonInput').value.trim();
    const duration = document.getElementById('warnDurationInput').value.trim();
    const inactivity = document.getElementById('warnInactivityInput').checked;
    if ((!reason && !inactivity) || !currentWarnTargetId) {
        showToast('Please write a reason.', 'error');
        return;
    }
    const btn = document.getElementById('warnSubmitBtn');
    setBtnLoading(btn, true);
    callAdmin('staff.warn', { targetId: currentWarnTargetId, reason: reason || 'Inactivity', duration: duration, inactivity: inactivity }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast(duration ? 'Temporary warning issued.' : 'Warning issued.', 'success');
        warnModal.classList.remove('active');
        if (currentView === 'staffActivity') loadStaffActivity(currentStaffActivityFilter); else loadStaff();
      } else if (d && d.error === 'invalid_duration') {
        showToast('Could not parse that duration — try e.g. 7d, 12h, 30m.', 'error');
      } else {
        showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
      }
    });
  });

  let currentStaffAppsFilter = 'pending';
  let currentStaffAppsRole = '';
  document.querySelectorAll('#staffAppsFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#staffAppsFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentStaffAppsFilter = btn.dataset.status;
      loadStaffApps(currentStaffAppsFilter);
    });
  });
  document.querySelectorAll('#staffAppsRoleFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#staffAppsRoleFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentStaffAppsRole = btn.dataset.role;
      loadStaffApps(currentStaffAppsFilter);
    });
  });
  function loadStaffApps(status) {
    return callAdmin('staffApplications.list', { status: status, role: currentStaffAppsRole }).then(function (d) {
      if (!d || !d.ok) return;
      const list = document.getElementById('staffAppsList');
      if (!d.applications.length) {
          list.innerHTML = '<p style="color:var(--muted);font-size:13px;">No applications here.</p>';
          return;
      }
      const roles = d.roles || {};
      list.innerHTML = d.applications.map(function (a) {
        const roleInfo = roles[a.role || 'staff'] || {};
        return renderStaffAppCard(a, roleInfo.fields || d.questionLabels, roleInfo.label || 'Staff Team');
      }).join('');
      d.applications.forEach(wireStaffAppActions);
      d.applications.forEach(loadApplicantInfo);
    });
  }
  function renderRecruitment(roles) {
    const list = document.getElementById('recruitmentList');
    list.innerHTML = Object.keys(roles).map(function (id) {
      const r = roles[id];
      return '<label class="recruitment-row' + (r.open ? '' : ' closed') + '" data-role-id="' + escapeHtml(id) + '">' +
        '<span>' + escapeHtml(r.label) + '</span>' +
        '<span class="pill ' + (r.open ? 'accepted' : 'denied') + '">' + (r.open ? 'open' : 'closed') + '</span>' +
        '<span class="switch"><input type="checkbox"' + (r.open ? ' checked' : '') + '/><span class="switch-track"></span></span>' +
      '</label>';
    }).join('');
    list.querySelectorAll('.recruitment-row input').forEach(function (input) {
      input.addEventListener('change', function () {
        const row = input.closest('.recruitment-row');
        const roleId = row.dataset.roleId;
        input.disabled = true;
        callAdmin('staffApplications.setRecruitment', { roleId: roleId, open: input.checked }).then(function (d) {
          if (d && d.ok) {
            showToast((roles[roleId] ? roles[roleId].label : roleId) + ' applications ' + (input.checked ? 'opened.' : 'closed.'), 'success');
            renderRecruitment(d.roles || roles);
          } else {
            input.checked = !input.checked;
            input.disabled = false;
            showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          }
        });
      });
    });
  }
  function loadRecruitment() {
    return callAdmin('staffApplications.getRecruitment').then(function (d) {
      if (d && d.ok && d.roles) renderRecruitment(d.roles);
    });
  }

  const AUTOREPLY_MODES = { auto: 'Auto (learn)', on: 'Always on', off: 'Off' };
  let autoreplyCustomRules = [];
  function autoreplyPrecision(r) {
    return r.precision == null ? '—' : Math.round(r.precision * 100) + '%';
  }
  function autoreplyStatePill(r) {
    if (r.override === 'off') return '<span class="pill denied">forced off</span>';
    if (r.override === 'on') return '<span class="pill accepted">forced on</span>';
    if (r.state !== 'active') return '<span class="pill denied" title="' + escapeHtml(r.reason || '') + '">paused</span>';
    return '<span class="pill ' + (r.reason === 'learning' ? 'auto' : 'accepted') + '">' + (r.reason === 'learning' ? 'learning' : 'active') + '</span>';
  }
  function autoreplyModeSelect(key, value) {
    return '<select class="text-input autoreply-mode" data-key="' + escapeHtml(key) + '">' + Object.keys(AUTOREPLY_MODES).map(function (m) {
      return '<option value="' + m + '"' + (value === m ? ' selected' : '') + '>' + AUTOREPLY_MODES[m] + '</option>';
    }).join('') + '</select>';
  }
  function bindAutoreplyModes(table) {
    table.querySelectorAll('.autoreply-mode').forEach(function (sel) {
      sel.addEventListener('change', function () {
        sel.disabled = true;
        callAdmin('autoreply.setOverride', { key: sel.dataset.key, mode: sel.value }).then(function (d) {
          if (d && d.ok) {
              showToast('Auto reply mode saved.', 'success');
              loadAutoreplies();
          }
          else {
              showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
              sel.disabled = false;
          }
        });
      });
    });
  }
  function renderAutoreplies(d) {
    const builtinTable = document.getElementById('autoreplyBuiltinTable');
    builtinTable.innerHTML = '<thead><tr><th>Rule</th><th>Good</th><th>Wrong</th><th>Precision</th><th>State</th><th>Mode</th></tr></thead><tbody>' +
      (d.builtin.map(function (r) {
        return '<tr><td><strong>' + escapeHtml(r.key) + '</strong><div class="autoreply-desc">' + escapeHtml(r.label) + '</div></td>' +
          '<td class="mono">' + r.good + (r.weak ? ' <span class="autoreply-weak" title="' + r.weak + ' counted as good because nobody marked them within 24h">(' + r.weak + ' silent)</span>' : '') + '</td>' +
          '<td class="mono">' + r.bad + '</td><td class="mono">' + autoreplyPrecision(r) + '</td><td>' + autoreplyStatePill(r) + '</td><td>' + autoreplyModeSelect(r.key, r.override) + '</td></tr>';
      }).join('') || emptyRow(6, 'No built-in rules.')) + '</tbody>';
    bindAutoreplyModes(builtinTable);

    autoreplyCustomRules = d.custom || [];
    const customTable = document.getElementById('autoreplyCustomTable');
    customTable.innerHTML = '<thead><tr><th>Name</th><th>Keywords</th><th>Reply</th><th>Good / Wrong</th><th>State</th><th>Mode</th><th></th></tr></thead><tbody>' +
      (autoreplyCustomRules.map(function (r) {
        const flags = [r.requireAll ? 'all keywords' : 'any keyword', r.ticketOnly ? 'tickets only' : 'everywhere', r.plain ? 'plain' : 'embed'].join(' · ');
        return '<tr data-rule-id="' + escapeHtml(r.id) + '"' + (r.enabled ? '' : ' style="opacity:0.55;"') + '>' +
          '<td><strong>' + escapeHtml(r.name) + '</strong><div class="autoreply-desc">' + escapeHtml(flags) + (r.enabled ? '' : ' · disabled') + '</div></td>' +
          '<td>' + (r.keywords || []).map(function (k) {
              return '<span class="pill report">' + escapeHtml(k) + '</span>';
          }).join(' ') + '</td>' +
          '<td class="autoreply-reply">' + escapeHtml(String(r.reply || '').slice(0, 140)) + (String(r.reply || '').length > 140 ? '…' : '') + '</td>' +
          '<td class="mono">' + r.good + ' / ' + r.bad + '</td><td>' + autoreplyStatePill(r) + '</td><td>' + autoreplyModeSelect('custom:' + r.id, r.override) + '</td>' +
          '<td><button type="button" class="btn-small" data-autoreply-edit="' + escapeHtml(r.id) + '">Edit</button> <button type="button" class="btn-small danger" data-autoreply-delete="' + escapeHtml(r.id) + '">Delete</button></td></tr>';
      }).join('') || emptyRow(7, 'No custom replies yet. Click "+ New reply" to add one.')) + '</tbody>';
    bindAutoreplyModes(customTable);
    customTable.querySelectorAll('[data-autoreply-edit]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const rule = autoreplyCustomRules.find(function (r) {
            return r.id === btn.dataset.autoreplyEdit;
        });
        if (rule) openAutoreplyForm(rule);
      });
    });
    customTable.querySelectorAll('[data-autoreply-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const rule = autoreplyCustomRules.find(function (r) {
            return r.id === btn.dataset.autoreplyDelete;
        });
        askConfirm('Delete this auto reply?', (rule ? '"' + rule.name + '"' : 'This reply') + ' will stop triggering immediately.', {}, function () {
          return callAdmin('autoreply.deleteCustom', { id: btn.dataset.autoreplyDelete }).then(function (r) {
            if (r && r.ok) {
                showToast('Auto reply deleted.', 'success');
                loadAutoreplies();
            }
            else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
          });
        });
      });
    });

    const feedbackTable = document.getElementById('autoreplyFeedbackTable');
    feedbackTable.innerHTML = '<thead><tr><th>When</th><th>Rule</th><th>Mark</th><th>User message</th><th>By</th></tr></thead><tbody>' +
      ((d.recent || []).map(function (e) {
        return '<tr><td class="mono">' + formatRelative(e.at) + '</td><td class="mono">' + escapeHtml(e.ruleKey) + '</td>' +
          '<td><span class="pill ' + (e.label === 'bad' ? 'denied' : 'accepted') + '">' + (e.label === 'bad' ? 'wrong reply' : 'solved') + '</span></td>' +
          '<td class="autoreply-reply">' + escapeHtml(String(e.text || '').slice(0, 160)) + '</td>' +
          '<td>' + (e.by ? userLink(e.by, e.byUsername || e.by) : '—') + '</td></tr>';
      }).join('') || emptyRow(5, 'No feedback yet.')) + '</tbody>';
  }
  function loadAutoreplies() {
    return callAdmin('autoreply.overview').then(function (d) {
      if (d && d.ok) renderAutoreplies(d);
      else if (d && d.error) showToast('Could not load auto replies: ' + d.error, 'error');
    });
  }
  let autoreplyEditingId = null;
  function openAutoreplyForm(rule) {
    autoreplyEditingId = rule ? rule.id : null;
    document.getElementById('autoreplyName').value = rule ? rule.name : '';
    document.getElementById('autoreplyKeywords').value = rule ? (rule.keywords || []).join(', ') : '';
    document.getElementById('autoreplyReply').value = rule ? rule.reply : '';
    document.getElementById('autoreplyRequireAll').checked = !!(rule && rule.requireAll);
    document.getElementById('autoreplyTicketOnly').checked = rule ? rule.ticketOnly !== false : true;
    document.getElementById('autoreplyPlain').checked = !!(rule && rule.plain);
    document.getElementById('autoreplyEnabled').checked = rule ? rule.enabled !== false : true;
    document.querySelector('#autoreplySaveBtn .btn-label').textContent = rule ? 'Save changes' : 'Save reply';
    document.getElementById('autoreplyForm').style.display = '';
    document.getElementById('autoreplyName').focus();
  }
  function closeAutoreplyForm() {
    autoreplyEditingId = null;
    document.getElementById('autoreplyForm').style.display = 'none';
  }
  document.getElementById('autoreplyNewBtn').addEventListener('click', function () {
      openAutoreplyForm(null);
  });
  document.getElementById('autoreplyCancelBtn').addEventListener('click', closeAutoreplyForm);
  document.getElementById('autoreplySaveBtn').addEventListener('click', function () {
    const btn = document.getElementById('autoreplySaveBtn');
    const payload = {
      id: autoreplyEditingId,
      name: document.getElementById('autoreplyName').value.trim(),
      keywords: document.getElementById('autoreplyKeywords').value.split(',').map(function (k) {
          return k.trim();
      }).filter(Boolean),
      reply: document.getElementById('autoreplyReply').value.trim(),
      requireAll: document.getElementById('autoreplyRequireAll').checked,
      ticketOnly: document.getElementById('autoreplyTicketOnly').checked,
      plain: document.getElementById('autoreplyPlain').checked,
      enabled: document.getElementById('autoreplyEnabled').checked
    };
    if (!payload.name || !payload.keywords.length || !payload.reply) {
        showToast('Name, at least one keyword and a reply are required.', 'error');
        return;
    }
    setBtnLoading(btn, true);
    callAdmin('autoreply.saveCustom', payload).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast('Auto reply saved.', 'success');
          closeAutoreplyForm();
          loadAutoreplies();
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  function scamFilterPct(v) {
      return v == null ? '—' : Math.round(v * 100) + ' %';
  }
  function scamFilterReasonText(score) {
    if (!score) return '—';
    if (score.reason === 'similar_to_report') return scamFilterPct(score.similarity) + ' similar to a report';
    if (score.reason === 'bayes') return 'probability ' + scamFilterPct(score.pScam);
    return escapeHtml(String(score.reason || '').replace(/_/g, ' '));
  }
  function scamFilterReviewPill(review) {
    if (!review) return '<span class="pill pending">awaiting review</span>';
    return review.label === 'wrong'
      ? '<span class="pill denied">wrong deletion</span>'
      : '<span class="pill accepted">confirmed scam</span>';
  }
  function renderScamFilter(d) {
    const s = d.settings || {};
    const st = d.stats || {};
    document.getElementById('scamFilterStats').innerHTML = [
      [st.deletedToday || 0, 'Deleted today', st.deletedToday > 0 ? 'warn' : ''],
      [st.deletedTotal || 0, 'Deleted total'],
      [st.pendingReview || 0, 'Awaiting review', st.pendingReview > 0 ? 'warn' : ''],
      [st.samples || 0, 'Learned scam examples'],
      [st.hamMessages || 0, 'Normal messages learned'],
      [st.reviewedWrong || 0, 'Wrong deletions', st.reviewedWrong > 0 ? 'danger' : ''],
      [st.attachmentOnlyDeletedTotal || 0, 'Attachment-only deleted'],
      [st.attachmentOnlyFalsePositives || 0, 'Attachment-only wrong', st.attachmentOnlyFalsePositives > 0 ? 'danger' : ''],
      [st.attachmentOnlyKnownFilenames || 0, 'Known scam filenames'],
      [st.linkDeletedTotal || 0, 'Scam links deleted']
    ].map(function (c) {
      return '<div class="stat-card"><div class="num ' + (c[2] || '') + '">' + c[0] + '</div><div class="label">' + c[1] + '</div></div>';
    }).join('');
    let state, cls;
    if (!s.enabled) {
        state = 'Off — nothing is deleted automatically.';
        cls = 'off';
    }
    else if (d.paused) {
        state = 'Paused since ' + formatRelative(d.paused.at) + ' (' + escapeHtml(d.paused.reason || 'too many wrong deletions') + '). Resume it once you have reviewed the recent deletions.';
        cls = 'paused';
    }
    else if ((st.samples || 0) < (s.minSamples || 0)) {
        state = 'Learning — copies of reported scams are deleted right away, probability-based deletion starts at ' + s.minSamples + ' learned examples (' + (st.samples || 0) + ' so far).';
        cls = 'learning';
    }
    else {
        state = 'Active — deleting messages that look like the learned scams.';
        cls = 'active';
    }
    const statusEl = document.getElementById('scamFilterStatus');
    statusEl.className = 'scamfilter-status ' + cls;
    statusEl.textContent = state;
    document.getElementById('scamFilterThreshold').value = Math.round((s.threshold || 0.95) * 100);
    document.getElementById('scamFilterSimilarity').value = Math.round((s.similarity || 0.75) * 100);
    document.getElementById('scamFilterMinSamples').value = s.minSamples || 8;
    document.getElementById('scamFilterMinTokens').value = s.minTokens || 4;
    document.getElementById('scamFilterPauseAfter').value = s.pauseAfterFalsePositives || 3;
    document.getElementById('scamFilterEnabled').checked = s.enabled !== false;
    document.getElementById('scamFilterTimeout').checked = !!s.timeoutOnDelete;
    document.getElementById('scamFilterDeleteAttachmentOnly').checked = s.deleteAttachmentOnly !== false;
    document.getElementById('scamFilterAttachmentOnlyMinCount').value = s.attachmentOnlyMinCount || 4;
    document.getElementById('scamFilterKnownFilename').checked = !!s.attachmentOnlyKnownFilename;
    document.getElementById('scamLinksEnabled').checked = s.blockLinks !== false;
    scamLinks = d.blockedLinks || [];
    renderScamLinks();
    document.getElementById('scamFilterResumeBtn').style.display = d.paused ? '' : 'none';
    document.getElementById('scamFilterResumeAttachmentOnlyBtn').style.display = d.attachmentOnlyPaused ? '' : 'none';
    const badge = document.getElementById('badgeScamFilter');
    if (badge) {
        badge.textContent = st.pendingReview || 0;
        badge.style.display = st.pendingReview > 0 ? '' : 'none';
    }

    const recentTable = document.getElementById('scamFilterRecentTable');
    recentTable.innerHTML = '<thead><tr><th>When</th><th>User</th><th>Message</th><th>Why</th><th>Review</th><th></th></tr></thead><tbody>' +
      ((d.recent || []).map(function (e) {
        const user = e.targetUserId
          ? '<span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(e.targetUserId, e.targetAvatar) + '"/>' + userLink(e.targetUserId, e.targetUsername || e.targetUserId) + '</span>'
          : '—';
        const reviewBy = e.review && e.review.by ? '<div class="autoreply-desc">by ' + userLink(e.review.by, e.review.byUsername || e.review.by) + ' · ' + formatRelative(e.review.at) + '</div>' : '';
        const actions = '<button type="button" class="btn-small danger" data-scamfilter-review="wrong" data-id="' + escapeHtml(e.id) + '"' + (e.review && e.review.label === 'wrong' ? ' disabled' : '') + '>Wrong</button> ' +
          '<button type="button" class="btn-small success" data-scamfilter-review="ok" data-id="' + escapeHtml(e.id) + '"' + (e.review && e.review.label === 'ok' ? ' disabled' : '') + '>Confirm</button>';
        return '<tr><td class="mono" style="white-space:nowrap;">' + formatRelative(e.timestamp) + '</td><td>' + user + '</td>' +
          '<td class="autoreply-reply">' + escapeHtml(String(e.messageContent || '').slice(0, 200)) + '</td>' +
          '<td class="mono">' + scamFilterReasonText(e.filterScore) + (e.timedOut ? '<div class="autoreply-desc">timed out 24 h</div>' : '') + '</td>' +
          '<td>' + scamFilterReviewPill(e.review) + reviewBy + '</td><td style="white-space:nowrap;">' + actions + '</td></tr>';
      }).join('') || emptyRow(6, 'The filter has not deleted anything yet.')) + '</tbody>';
    recentTable.querySelectorAll('button[data-scamfilter-review]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const label = btn.dataset.scamfilterReview;
        const run = function () {
          return callAdmin('scamfilter.review', { id: btn.dataset.id, label: label }).then(function (r) {
            if (r && r.ok) {
                showToast(label === 'wrong' ? 'Marked as wrong deletion — the filter learned from it.' + (r.paused ? ' The filter paused itself.' : '') : 'Confirmed as scam.', 'success');
                loadScamFilter();
            }
            else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
          });
        };
        if (label === 'wrong') askConfirm('Mark as wrong deletion?', 'The message goes on the safe list and its report (if any) stops being used as an example.', {}, run);
        else run();
      });
    });

    const samplesTable = document.getElementById('scamFilterSamplesTable');
    samplesTable.innerHTML = '<thead><tr><th>When</th><th>Source</th><th>Text</th><th>Sender</th><th>State</th><th></th></tr></thead><tbody>' +
      ((d.samples || []).map(function (e) {
        let state;
        if (e.ignored) state = '<span class="pill denied">ignored</span>';
        else if (e.pendingReview) state = '<span class="pill pending">not confirmed</span>';
        else if (e.active) state = '<span class="pill accepted">used</span>';
        else state = '<span class="pill">unused</span>';
        const btn = e.pendingReview ? '' : '<button type="button" class="btn-small' + (e.ignored ? '' : ' danger') + '" data-scamfilter-ignore="' + (e.ignored ? '0' : '1') + '" data-id="' + escapeHtml(e.id) + '">' + (e.ignored ? 'Use again' : 'Ignore') + '</button>';
        return '<tr><td class="mono" style="white-space:nowrap;">' + formatRelative(e.timestamp) + '</td><td><span class="pill ' + escapeHtml(e.type) + '">' + escapeHtml(e.type) + '</span>' + (e.reporterUsername ? '<div class="autoreply-desc">' + escapeHtml(e.reporterUsername) + '</div>' : '') + '</td>' +
          '<td class="autoreply-reply">' + escapeHtml(e.text) + '</td><td>' + (e.targetUserId ? userLink(e.targetUserId, e.targetUsername || e.targetUserId) : '—') + '</td><td>' + state + '</td><td>' + btn + '</td></tr>';
      }).join('') || emptyRow(6, 'No examples yet — scam reports with text will show up here.')) + '</tbody>';
    samplesTable.querySelectorAll('button[data-scamfilter-ignore]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        callAdmin('scamfilter.ignoreSample', { id: btn.dataset.id, ignored: btn.dataset.scamfilterIgnore === '1' }).then(function (r) {
          if (r && r.ok) {
              showToast(btn.dataset.scamfilterIgnore === '1' ? 'Example ignored.' : 'Example is used again.', 'success');
              loadScamFilter();
          }
          else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
        });
      });
    });
  }
  let scamLinks = [];
  function renderScamLinks() {
    const q = document.getElementById('scamLinksSearch').value.trim().toLowerCase();
    const list = scamLinks.slice().sort(function (a, b) {
        return (b.addedAt || 0) - (a.addedAt || 0);
    }).filter(function (l) {
        return !q || l.pattern.indexOf(q) !== -1;
    });
    document.getElementById('scamLinksCount').textContent = scamLinks.length + (scamLinks.length === 1 ? ' link blocked' : ' links blocked');
    const box = document.getElementById('scamLinksList');
    if (!list.length) {
        box.innerHTML = '<p class="sl-empty">' + (scamLinks.length ? 'No blocked link matches your search.' : 'No links blocked yet. Add the first one above.') + '</p>';
        return;
    }
    box.innerHTML = list.map(function (l) {
      const meta = [];
      meta.push(l.hits ? l.hits + (l.hits === 1 ? ' deletion' : ' deletions') + (l.lastHitAt ? ', last ' + formatRelative(l.lastHitAt) : '') : 'no deletions yet');
      if (l.addedAt) meta.push('added ' + formatRelative(l.addedAt) + (l.addedByUsername ? ' by ' + l.addedByUsername : ''));
      return '<div class="sl-row"><div class="sl-main"><span class="sl-pattern">' + escapeHtml(l.pattern) + '</span><span class="sl-meta">' + escapeHtml(meta.join(' · ')) + '</span></div>' +
        '<button type="button" class="btn-small danger" data-scam-link-remove="' + escapeHtml(l.pattern) + '">Remove</button></div>';
    }).join('');
    box.querySelectorAll('button[data-scam-link-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const pattern = btn.dataset.scamLinkRemove;
        askConfirm('Unblock this link?', pattern + ' will no longer be deleted automatically.', { okLabel: 'Remove' }, function () {
          return callAdmin('scamfilter.removeLink', { pattern: pattern }).then(function (r) {
            if (r && r.ok) {
                showToast('Link unblocked.', 'success');
                scamLinks = scamLinks.filter(function (l) {
                    return l.pattern !== pattern;
                });
                renderScamLinks();
            }
            else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
          });
        });
      });
    });
  }
  document.getElementById('scamLinksSearch').addEventListener('input', renderScamLinks);
  document.getElementById('scamLinksAddBtn').addEventListener('click', function () {
    const btn = document.getElementById('scamLinksAddBtn');
    const input = document.getElementById('scamLinksInput');
    const text = input.value.trim();
    if (!text) {
        showToast('Paste at least one link or domain.', 'error');
        return;
    }
    setBtnLoading(btn, true);
    callAdmin('scamfilter.addLinks', { links: text }).then(function (r) {
      setBtnLoading(btn, false);
      if (!r || !r.ok) {
          showToast(r && r.error === 'too_many' ? 'The list is full (2000 links).' : 'Failed: ' + (r && r.error || 'unknown error'), 'error');
          return;
      }
      const parts = [];
      if (r.added.length) parts.push(r.added.length + (r.added.length === 1 ? ' link blocked' : ' links blocked'));
      if (r.existing.length) parts.push(r.existing.length + ' already on the list');
      if (r.invalid.length) parts.push('not a link: ' + r.invalid.slice(0, 3).join(', ') + (r.invalid.length > 3 ? '…' : ''));
      showToast(parts.join(' · ') || 'Nothing to add.', r.added.length ? 'success' : 'error');
      input.value = r.invalid.join('\n');
      loadScamFilter();
    });
  });
  document.getElementById('scamLinksInput').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) document.getElementById('scamLinksAddBtn').click();
  });
  document.getElementById('scamLinksEnabled').addEventListener('change', function () {
    const el = this;
    callAdmin('scamfilter.saveSettings', { settings: { blockLinks: el.checked } }).then(function (r) {
      if (r && r.ok) showToast(el.checked ? 'Blocked links are deleted again.' : 'Blocked links are no longer deleted.', 'success');
      else {
          el.checked = !el.checked;
          showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
      }
    });
  });
  function loadScamFilter() {
    return callAdmin('scamfilter.overview').then(function (d) {
      if (d && d.ok) renderScamFilter(d);
      else if (d && d.error) showToast('Could not load the scam filter: ' + d.error, 'error');
    });
  }
  function scamFilterSettingsPayload() {
    return {
      enabled: document.getElementById('scamFilterEnabled').checked,
      timeoutOnDelete: document.getElementById('scamFilterTimeout').checked,
      deleteAttachmentOnly: document.getElementById('scamFilterDeleteAttachmentOnly').checked,
      attachmentOnlyKnownFilename: document.getElementById('scamFilterKnownFilename').checked,
      attachmentOnlyMinCount: Number(document.getElementById('scamFilterAttachmentOnlyMinCount').value),
      threshold: Number(document.getElementById('scamFilterThreshold').value) / 100,
      similarity: Number(document.getElementById('scamFilterSimilarity').value) / 100,
      minSamples: Number(document.getElementById('scamFilterMinSamples').value),
      minTokens: Number(document.getElementById('scamFilterMinTokens').value),
      pauseAfterFalsePositives: Number(document.getElementById('scamFilterPauseAfter').value)
    };
  }
  document.getElementById('scamFilterSaveBtn').addEventListener('click', function () {
    const btn = document.getElementById('scamFilterSaveBtn');
    setBtnLoading(btn, true);
    callAdmin('scamfilter.saveSettings', { settings: scamFilterSettingsPayload() }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast('Scam filter settings saved.', 'success');
          loadScamFilter();
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  document.getElementById('scamFilterResumeBtn').addEventListener('click', function () {
    callAdmin('scamfilter.saveSettings', { settings: scamFilterSettingsPayload(), resume: true }).then(function (d) {
      if (d && d.ok) {
          showToast('Scam filter resumed.', 'success');
          loadScamFilter();
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  document.getElementById('scamFilterResumeAttachmentOnlyBtn').addEventListener('click', function () {
    callAdmin('scamfilter.saveSettings', { settings: scamFilterSettingsPayload(), resumeAttachmentOnly: true }).then(function (d) {
      if (d && d.ok) {
          showToast('Attachment-only rule resumed.', 'success');
          loadScamFilter();
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  document.getElementById('scamFilterTestBtn').addEventListener('click', function () {
    const text = document.getElementById('scamFilterTestText').value.trim();
    const out = document.getElementById('scamFilterTestResult');
    if (!text) {
        out.textContent = 'Paste a message first.';
        return;
    }
    out.textContent = 'Scoring…';
    callAdmin('scamfilter.test', { text: text }).then(function (d) {
      if (!d || !d.ok) {
          out.textContent = 'Failed: ' + (d && d.error || 'unknown error');
          return;
      }
      const r = d.decision;
      const verdict = r.action === 'delete' ? 'Would delete' : 'Would keep';
      if (r.blockedLink) {
          out.innerHTML = '<span class="pill denied">' + verdict + '</span> contains the blocked link <strong>' + escapeHtml(r.blockedLink) + '</strong>';
          return;
      }
      out.innerHTML = '<span class="pill ' + (r.action === 'delete' ? 'denied' : 'accepted') + '">' + verdict + '</span> ' +
        escapeHtml(String(r.reason || '').replace(/_/g, ' ')) + ' · probability ' + scamFilterPct(r.pScam) + ' · closest example ' + scamFilterPct(r.similarity) +
        (r.matched ? ' (' + escapeHtml(r.matched.type) + ': ' + escapeHtml(String(r.matched.text || '').slice(0, 80)) + ')' : '') + ' · ' + r.tokens + ' words';
    });
  });
  const STATUS_PAGE_LABELS = { operational: 'Operational', updating: 'Updating', maintenance: 'Under Maintenance', degraded: 'Degraded Performance', outage: 'Outage' };
  function renderStatusPage(d) {
    document.getElementById('statusPageMeta').textContent = 'Last updated: ' + formatDateTime(d.updatedAt ? new Date(d.updatedAt).getTime() : null);
    const table = document.getElementById('statusPageTable');
    table.innerHTML = '<thead><tr><th>Service</th><th>Status</th><th>Note</th></tr></thead><tbody>' +
      (d.services || []).map(function (s) {
        const options = Object.keys(STATUS_PAGE_LABELS).map(function (key) {
          return '<option value="' + key + '"' + (s.status === key ? ' selected' : '') + '>' + STATUS_PAGE_LABELS[key] + '</option>';
        }).join('');
        return '<tr data-name="' + escapeHtml(s.name) + '"><td>' + escapeHtml(s.name) + '</td>' +
          '<td><select class="text-input status-page-status">' + options + '</select></td>' +
          '<td><input type="text" class="text-input status-page-note" maxlength="200" placeholder="Optional note" value="' + escapeHtml(s.note || '') + '"/></td></tr>';
      }).join('') + '</tbody>';
  }
  function loadStatusPage() {
    return callAdmin('status.overview').then(function (d) {
      if (d && d.ok) renderStatusPage(d);
      else if (d && d.error) showToast('Could not load the status page: ' + d.error, 'error');
    });
  }
  function statusPageServicesPayload() {
    return Array.from(document.querySelectorAll('#statusPageTable tbody tr')).map(function (row) {
      return {
        name: row.dataset.name,
        status: row.querySelector('.status-page-status').value,
        note: row.querySelector('.status-page-note').value
      };
    });
  }
  document.getElementById('statusPageSaveBtn').addEventListener('click', function () {
    const btn = document.getElementById('statusPageSaveBtn');
    setBtnLoading(btn, true);
    callAdmin('status.update', { services: statusPageServicesPayload() }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast('Status page updated.', 'success');
          renderStatusPage(d);
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  let partnerDataTiers = ['media', 'partner', 'partner_plus'];
  function partnerRowHtml(p) {
    const isNew = !p.discordId;
    const tierOptions = partnerDataTiers.map(function (t) {
        return '<option value="' + t + '"' + (p.tier === t ? ' selected' : '') + '>' + t + '</option>';
    }).join('');
    return '<tr data-discord-id="' + escapeHtml(p.discordId || '') + '"' + (isNew ? ' class="partner-new-row"' : '') + '>' +
      '<td>' + (isNew ? '<input type="text" class="text-input pd-discordId" placeholder="Discord ID" style="width:170px;"/>' : userLink(p.discordId, p.username || p.discordId) + '<div class="muted">' + escapeHtml(p.discordId) + '</div>') + '</td>' +
      '<td><input type="text" class="text-input pd-code" maxlength="32" value="' + escapeHtml(p.code || '') + '" style="width:120px;"/></td>' +
      '<td><input type="number" class="text-input pd-percentage" min="0" max="100" step="0.5" value="' + escapeHtml(String(p.percentage != null ? p.percentage : '')) + '" style="width:80px;"/></td>' +
      '<td><select class="text-input pd-tier">' + tierOptions + '</select></td>' +
      '<td><input type="number" class="text-input pd-discountPercentage" min="0" max="100" step="0.5" value="' + escapeHtml(String(p.discountPercentage != null ? p.discountPercentage : '')) + '" style="width:80px;"/></td>' +
      '<td><input type="text" class="text-input pd-socialLink" maxlength="300" value="' + escapeHtml(p.socialLink || '') + '" style="width:200px;"/></td>' +
      '<td><input type="text" class="text-input pd-whopPromoId" maxlength="80" value="' + escapeHtml(p.whopPromoId || '') + '" style="width:150px;"/></td>' +
      '<td>' + (isNew ? '—' : formatDateTime(p.createdAt)) + '</td>' +
      '<td class="actions-cell"><button type="button" class="btn-small success pd-save">' + (isNew ? 'Add' : 'Save') + '</button>' +
      (isNew ? '' : ' <button type="button" class="btn-small danger pd-delete">Delete</button>') + '</td></tr>';
  }
  function partnerRowPayload(row) {
    const val = function (cls) {
        const el = row.querySelector('.' + cls);
        return el ? el.value.trim() : '';
    };
    return {
      discordId: row.dataset.discordId || val('pd-discordId'),
      code: val('pd-code'), percentage: val('pd-percentage'), tier: val('pd-tier'),
      discountPercentage: val('pd-discountPercentage'), socialLink: val('pd-socialLink'), whopPromoId: val('pd-whopPromoId')
    };
  }
  function renderPartnerData(d) {
    partnerDataTiers = d.tiers || partnerDataTiers;
    const partners = d.partners || [];
    document.getElementById('partnerDataMeta').textContent = partners.length + ' creator' + (partners.length === 1 ? '' : 's') + ' · ' + (d.whopClaims || []).length + ' Whop claims · ' + (d.partnerOrders || []).length + ' orders';
    document.getElementById('partnerSyncMeta').textContent = 'Last sync from Google Sheets: ' + formatDateTime(d.syncedAt) + (d.syncError ? ' · last attempt failed: ' + d.syncError : '');
    document.getElementById('partnerDataTable').innerHTML =
      '<thead><tr><th>Creator</th><th>Code</th><th>Commission %</th><th>Tier</th><th>Discount %</th><th>Social link</th><th>Whop promo id</th><th>Created</th><th></th></tr></thead><tbody>' +
      partners.map(partnerRowHtml).join('') + partnerRowHtml({ tier: 'media' }) + '</tbody>';
    document.getElementById('whopClaimsTable').innerHTML =
      '<thead><tr><th>Whop user</th><th>Discord</th><th>Claimed</th><th>Membership</th><th>Name</th><th>Email</th></tr></thead><tbody>' +
      (d.whopClaims || []).map(function (c) {
        return '<tr><td>' + escapeHtml(c.whopUserId) + '</td><td>' + userLink(c.discordId, c.username || c.discordId) + '</td><td>' + formatDateTime(c.claimedAt) + '</td><td>' + escapeHtml(c.whopMembershipId || '—') + '</td><td>' + escapeHtml(c.name || '—') + '</td><td>' + escapeHtml(c.email || '—') + '</td></tr>';
      }).join('') + '</tbody>';
    document.getElementById('partnerOrdersTable').innerHTML =
      '<thead><tr><th>When</th><th>Code</th><th>Whop user</th><th>Amount</th><th>Payment</th></tr></thead><tbody>' +
      (d.partnerOrders || []).map(function (o) {
        return '<tr><td>' + formatDateTime(o.timestamp) + '</td><td>' + escapeHtml(o.code) + '</td><td>' + escapeHtml(o.whopUserId || '—') + '</td><td>' + (o.amount ? o.amount.toFixed(2) + ' ' + escapeHtml(String(o.currency || '').toUpperCase()) : '—') + '</td><td>' + escapeHtml(o.paymentId || '—') + '</td></tr>';
      }).join('') + '</tbody>';
  }
  function loadPartnerData() {
    return callAdmin('partnerData.overview').then(function (d) {
      if (d && d.ok) renderPartnerData(d);
      else if (d && d.error) showToast('Could not load partner data: ' + d.error, 'error');
    });
  }
  document.getElementById('partnerDataTable').addEventListener('click', function (e) {
    const saveBtn = e.target.closest('.pd-save');
    const deleteBtn = e.target.closest('.pd-delete');
    const row = e.target.closest('tr');
    if (!row) return;
    if (saveBtn) {
      const partner = partnerRowPayload(row);
      if (!partner.discordId || !partner.code) {
          showToast('Discord ID and code are required.', 'error');
          return;
      }
      saveBtn.disabled = true;
      callAdmin('partnerData.upsert', { partner: partner }).then(function (d) {
        saveBtn.disabled = false;
        if (d && d.ok) {
            showToast('Creator saved.', 'success');
            loadPartnerData();
        }
        else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
      });
    } else if (deleteBtn) {
      askConfirm('Delete creator?', 'Removes ' + row.dataset.discordId + ' from the partner list. Their Discord role and Whop promo code are not touched.', {}, function () {
        callAdmin('partnerData.delete', { discordId: row.dataset.discordId }).then(function (d) {
          if (d && d.ok) {
              showToast('Creator removed.', 'success');
              loadPartnerData();
          }
          else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
        });
      });
    }
  });
  document.getElementById('partnerSyncBtn').addEventListener('click', function () {
    const btn = document.getElementById('partnerSyncBtn');
    setBtnLoading(btn, true);
    callAdmin('partnerData.sync').then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast('Synced from Google Sheets.', 'success');
          renderPartnerData(d);
      }
      else showToast('Sync failed: ' + (d && (d.syncError || d.error) || 'unknown error'), 'error');
    });
  });
  const PA_FILE_URL = 'https://api.frostclient.eu/admin/partner-assets/file';
  const PA_UPLOAD_URL = 'https://api.frostclient.eu/admin/partner-assets/upload';
  const PA_ICON_UPLOAD = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>';
  const PA_ICON_FILE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z"/><path d="M14 3v5h5"/></svg>';
  let paPartners = [];
  let paSelected = null;
  let paMaxBytes = 200 * 1024 * 1024;
  let paExtensions = ['.gif', '.png', '.jpg', '.jpeg', '.webp', '.mp4', '.mov', '.webm', '.zip', '.pdf', '.psd'];
  let paRenaming = null;
  const PA_TIER_LABELS = { media: 'Media', partner: 'Partner', partner_plus: 'Partner+' };
  function paFormatSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(1) + ' MB';
  }
  function paFileUrl(discordId, file, inline) {
    return PA_FILE_URL + '?token=' + encodeURIComponent(loadToken()) + '&discordId=' + encodeURIComponent(discordId) + '&file=' + encodeURIComponent(file) + (inline ? '&inline=1' : '');
  }
  function paDisplayName(p) {
    return p.name || p.username || p.discordId;
  }
  function paTierBadge(p) {
    if (!p.hasRole) return '<span class="pa-tier norole" title="No creator role on Discord, so they cannot open the dashboard">No role</span>';
    return p.tier ? '<span class="pa-tier ' + escapeHtml(p.tier) + '">' + escapeHtml(PA_TIER_LABELS[p.tier] || p.tier) + '</span>' : '';
  }
  function paAvatar(p) {
    return p.avatar ? '<img class="pa-avatar" src="' + escapeHtml(p.avatar) + '" alt=""/>' : '<span class="pa-avatar"></span>';
  }
  function renderPartnerAssetList() {
    const q = document.getElementById('paSearch').value.trim().toLowerCase();
    const list = paPartners.filter(function (p) {
        return !q || [p.name, p.username, p.code, p.discordId].some(function (v) {
            return v && String(v).toLowerCase().includes(q);
        });
    });
    document.getElementById('paList').innerHTML = list.length ? list.map(function (p) {
      return '<button type="button" class="pa-item' + (p.discordId === paSelected ? ' active' : '') + '" data-pa-id="' + escapeHtml(p.discordId) + '">' + paAvatar(p) +
        '<span class="pa-item-text"><span class="pa-item-name">' + escapeHtml(paDisplayName(p)) + '</span><span class="pa-item-sub">' + escapeHtml(p.username ? '@' + p.username : p.discordId) + (p.code ? ' · ' + escapeHtml(p.code) : '') + '</span></span>' +
        '<span class="pa-count" title="Files">' + p.assets.length + '</span></button>';
    }).join('') : '<div class="pa-empty">No creator matches.</div>';
  }
  function paCurrent() {
    return paPartners.find(function (p) {
        return p.discordId === paSelected;
    }) || null;
  }
  function renderPartnerAssetMain() {
    const main = document.getElementById('paMain');
    const p = paCurrent();
    if (!p) {
      main.innerHTML = '<div class="pa-empty">Pick a creator on the left.</div>';
      return;
    }
    const cards = p.assets.map(function (a) {
      const ext = (a.filename.split('.').pop() || '').toLowerCase();
      const url = paFileUrl(p.discordId, a.filename, true);
      let thumb = PA_ICON_FILE;
      if (/^(gif|png|jpe?g|webp)$/.test(ext)) thumb = '<img loading="lazy" src="' + escapeHtml(url) + '" alt=""/>';
      else if (/^(mp4|webm|mov)$/.test(ext)) thumb = '<video src="' + escapeHtml(url) + '#t=0.1" preload="metadata" muted playsinline></video>';
      const renaming = paRenaming === a.filename;
      return '<div class="pa-card" data-pa-file="' + escapeHtml(a.filename) + '"><div class="pa-thumb">' + thumb + '</div><div class="pa-card-body">' +
        (renaming ? '<input type="text" class="text-input pa-name-input" maxlength="120" value="' + escapeHtml(a.filename) + '"/>' : '<div class="pa-name">' + escapeHtml(a.filename) + '</div>') +
        '<div class="pa-meta">' + paFormatSize(a.size) + ' · ' + formatDateTime(Date.parse(a.mtime)) + '</div><div class="pa-actions">' +
        (renaming
          ? '<button type="button" class="btn-small success" data-pa-act="rename-save">Save</button><button type="button" class="btn-small" data-pa-act="rename-cancel">Cancel</button>'
          : '<a class="btn-small" href="' + escapeHtml(paFileUrl(p.discordId, a.filename, false)) + '">Download</a><button type="button" class="btn-small" data-pa-act="rename">Rename</button><button type="button" class="btn-small" data-pa-act="replace">Replace</button><button type="button" class="btn-small danger" data-pa-act="delete">Delete</button>') +
        '</div></div></div>';
    }).join('');
    main.innerHTML = '<div class="pa-head">' + paAvatar(p) + '<div class="pa-head-text"><div class="pa-head-name">' + escapeHtml(paDisplayName(p)) + paTierBadge(p) + '</div><div class="muted">' +
      (p.username ? '@' + escapeHtml(p.username) + ' · ' : '') + escapeHtml(p.discordId) + (p.code ? ' · code ' + escapeHtml(p.code) : '') + '</div></div></div>' +
      '<label class="pa-drop" id="paDrop">' + PA_ICON_UPLOAD + '<span>Drop files here or click to upload</span><span class="muted">' + escapeHtml(paExtensions.join(' ')) + ' · max ' + paFormatSize(paMaxBytes) + '</span><input type="file" id="paFileInput" multiple hidden accept="' + escapeHtml(paExtensions.join(',')) + '"/></label>' +
      '<div class="pa-progress" id="paProgress"></div>' +
      (p.assets.length ? '<div class="pa-grid">' + cards + '</div>' : '<div class="pa-empty">No files yet. Anything you upload shows up on their Assets page right away.</div>');
    const nameInput = main.querySelector('.pa-name-input');
    if (nameInput) {
      nameInput.focus();
      const dot = nameInput.value.lastIndexOf('.');
      nameInput.setSelectionRange(0, dot > 0 ? dot : nameInput.value.length);
    }
  }
  function paSetAssets(discordId, assets) {
    const p = paPartners.find(function (x) {
        return x.discordId === discordId;
    });
    if (p) p.assets = assets || [];
    renderPartnerAssetList();
    if (discordId === paSelected) renderPartnerAssetMain();
  }
  function loadPartnerAssets() {
    return callAdmin('partnerAssets.list').then(function (d) {
      if (!d || !d.ok) {
        if (d && d.error && d.error !== 'insufficient_permission') showToast('Could not load partner assets: ' + d.error, 'error');
        return;
      }
      paPartners = d.partners || [];
      paMaxBytes = d.maxBytes || paMaxBytes;
      paExtensions = d.extensions || paExtensions;
      if (paSelected && !paCurrent()) paSelected = null;
      renderPartnerAssetList();
      renderPartnerAssetMain();
    });
  }
  function paUploadOne(discordId, file, name, overwrite) {
    return new Promise(function (resolve) {
      const row = document.createElement('div');
      row.className = 'pa-progress-row';
      row.innerHTML = '<span class="pa-progress-name"></span><span class="pa-pct">0%</span><div class="pa-bar"><span></span></div>';
      row.querySelector('.pa-progress-name').textContent = name;
      const box = document.getElementById('paProgress');
      if (box) box.appendChild(row);
      const bar = row.querySelector('.pa-bar span');
      const pct = row.querySelector('.pa-pct');
      const xhr = new XMLHttpRequest();
      xhr.open('POST', PA_UPLOAD_URL + '?token=' + encodeURIComponent(loadToken()) + '&discordId=' + encodeURIComponent(discordId) + '&file=' + encodeURIComponent(name) + (overwrite ? '&overwrite=1' : ''));
      xhr.setRequestHeader('Content-Type', 'application/octet-stream');
      xhr.upload.onprogress = function (e) {
        if (!e.lengthComputable) return;
        const v = Math.round(e.loaded / e.total * 100);
        bar.style.width = v + '%';
        pct.textContent = v + '%';
      };
      const done = function (data) {
        if (!data || !data.ok) {
          row.querySelector('.pa-bar').classList.add('failed');
          pct.textContent = 'Failed';
        } else row.remove();
        resolve(data || { ok: false, error: 'network_error' });
      };
      xhr.onload = function () {
        let data = null;
        try { data = JSON.parse(xhr.responseText); } catch (e) { data = { ok: false, error: 'http_' + xhr.status }; }
        done(data);
      };
      xhr.onerror = function () {
          done({ ok: false, error: 'network_error' });
      };
      xhr.send(file);
    });
  }
  const PA_UPLOAD_ERRORS = { too_large: 'file is too big', bad_filename: 'file type or name not allowed', bad_partner: 'invalid creator', exists: 'a file with that name already exists', empty_file: 'file is empty', forbidden: 'no permission' };
  function paUploadFiles(files, replaceName) {
    const p = paCurrent();
    if (!p || !files.length) return;
    const discordId = p.discordId;
    const existing = new Set(p.assets.map(function (a) {
        return a.filename;
    }));
    const queue = Array.from(files).filter(function (f) {
      const name = replaceName || f.name;
      const ext = '.' + (name.split('.').pop() || '').toLowerCase();
      if (paExtensions.indexOf(ext) < 0) {
          showToast(name + ': file type not allowed.', 'error');
          return false;
      }
      if (f.size > paMaxBytes) {
          showToast(name + ': file is bigger than ' + paFormatSize(paMaxBytes) + '.', 'error');
          return false;
      }
      return true;
    });
    if (!queue.length) return;
    const clashes = replaceName ? [] : queue.filter(function (f) {
        return existing.has(f.name);
    }).map(function (f) {
        return f.name;
    });
    const run = function () {
      let chain = Promise.resolve();
      let okCount = 0;
      queue.forEach(function (f) {
        chain = chain.then(function () {
          return paUploadOne(discordId, f, replaceName || f.name, !!replaceName || clashes.indexOf(f.name) >= 0).then(function (d) {
            if (d.ok) {
                okCount++;
                paSetAssets(discordId, d.assets);
            }
            else showToast((replaceName || f.name) + ': ' + (PA_UPLOAD_ERRORS[d.error] || d.error || 'upload failed'), 'error');
          });
        });
      });
      chain.then(function () {
        if (okCount) showToast(replaceName ? 'File replaced.' : okCount + ' file' + (okCount === 1 ? '' : 's') + ' uploaded.', 'success');
      });
    };
    if (clashes.length) {
      askConfirm('Replace existing files?', clashes.join(', ') + (clashes.length === 1 ? ' already exists' : ' already exist') + ' for this creator. Uploading replaces ' + (clashes.length === 1 ? 'it' : 'them') + '.', { okLabel: 'Replace', tone: 'primary' }).then(function (r) {
          if (r.ok) run();
      });
    } else run();
  }
  document.getElementById('paSearch').addEventListener('input', renderPartnerAssetList);
  document.getElementById('paList').addEventListener('click', function (e) {
    const item = e.target.closest('[data-pa-id]');
    if (!item) return;
    paSelected = item.dataset.paId;
    paRenaming = null;
    renderPartnerAssetList();
    renderPartnerAssetMain();
  });
  const paMain = document.getElementById('paMain');
  paMain.addEventListener('change', function (e) {
    if (e.target.id === 'paFileInput') {
      paUploadFiles(e.target.files, null);
      e.target.value = '';
    }
  });
  paMain.addEventListener('dragover', function (e) {
    const drop = e.target.closest('#paDrop');
    if (!drop) return;
    e.preventDefault();
    drop.classList.add('over');
  });
  paMain.addEventListener('dragleave', function (e) {
    const drop = e.target.closest('#paDrop');
    if (drop && !drop.contains(e.relatedTarget)) drop.classList.remove('over');
  });
  paMain.addEventListener('drop', function (e) {
    const drop = e.target.closest('#paDrop');
    if (!drop) return;
    e.preventDefault();
    drop.classList.remove('over');
    paUploadFiles(e.dataTransfer.files, null);
  });
  function paRenameSave(card) {
    const p = paCurrent();
    const input = card.querySelector('.pa-name-input');
    if (!p || !input) return;
    const file = card.dataset.paFile;
    const next = input.value.trim();
    if (!next || next === file) {
      paRenaming = null;
      renderPartnerAssetMain();
      return;
    }
    if (next.split('.').pop().toLowerCase() !== file.split('.').pop().toLowerCase()) {
      showToast('Keep the same file extension.', 'error');
      return;
    }
    callAdmin('partnerAssets.rename', { discordId: p.discordId, file: file, newName: next }).then(function (d) {
      if (d && d.ok) {
        paRenaming = null;
        paSetAssets(p.discordId, d.assets);
        showToast('File renamed.', 'success');
      } else showToast('Rename failed: ' + (PA_UPLOAD_ERRORS[d && d.error] || (d && d.error) || 'unknown error'), 'error');
    });
  }
  paMain.addEventListener('keydown', function (e) {
    if (!e.target.classList.contains('pa-name-input')) return;
    if (e.key === 'Enter') paRenameSave(e.target.closest('.pa-card'));
    else if (e.key === 'Escape') {
      paRenaming = null;
      renderPartnerAssetMain();
    }
  });
  paMain.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-pa-act]');
    if (!btn) return;
    const card = btn.closest('.pa-card');
    const p = paCurrent();
    if (!card || !p) return;
    const file = card.dataset.paFile;
    const act = btn.dataset.paAct;
    if (act === 'rename') {
      paRenaming = file;
      renderPartnerAssetMain();
    } else if (act === 'rename-cancel') {
      paRenaming = null;
      renderPartnerAssetMain();
    } else if (act === 'rename-save') {
      paRenameSave(card);
    } else if (act === 'replace') {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.' + file.split('.').pop();
      input.addEventListener('change', function () {
          if (input.files.length) paUploadFiles([input.files[0]], file);
      });
      input.click();
    } else if (act === 'delete') {
      askConfirm('Delete file?', file + ' will be removed from ' + paDisplayName(p) + "'s dashboard. This cannot be undone.", { okLabel: 'Delete' }, function () {
        return callAdmin('partnerAssets.delete', { discordId: p.discordId, file: file }).then(function (d) {
          if (d && d.ok) {
            paSetAssets(p.discordId, d.assets);
            showToast('File deleted.', 'success');
          } else showToast('Delete failed: ' + (d && d.error || 'unknown error'), 'error');
        });
      });
    }
  });
  function describeLiteBoostSync(sync) {
    return Object.keys(sync || {}).map(function (k) {
        return k + ' ' + String(sync[k]).replace(/_/g, ' ');
    }).join(', ') || 'nothing to do';
  }
  function renderLiteBoosts(d) {
    document.getElementById('liteBoostsInput').value = d.boosts;
    const messages = d.messages || {};
    document.getElementById('liteBoostsMeta').textContent = 'Currently ' + d.boosts + ' boost' + (d.boosts === 1 ? '' : 's') + ' required · Perks embed: ' +
      (messages.perks ? 'posted' : 'not posted yet') + ' · Download embed: ' + (messages.download ? 'posted' : 'not posted yet');
    document.querySelector('#liteBoostsSendBtn .btn-label').textContent = messages.perks && messages.download ? 'Update embeds' : 'Send embeds';
  }
  function loadLiteBoosts() {
    return callAdmin('liteBoosts.overview', {}).then(function (d) {
      if (d && d.ok) renderLiteBoosts(d);
      else if (d && d.error) showToast('Could not load Lite boost settings: ' + d.error, 'error');
    });
  }
  document.getElementById('liteBoostsSaveBtn').addEventListener('click', function () {
    const btn = document.getElementById('liteBoostsSaveBtn');
    const boosts = parseInt(document.getElementById('liteBoostsInput').value, 10);
    if (!(boosts >= 1 && boosts <= 20)) {
        showToast('Enter a number between 1 and 20.', 'error');
        return;
    }
    setBtnLoading(btn, true);
    callAdmin('liteBoosts.update', { boosts: boosts }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast('Saved. Embeds: ' + describeLiteBoostSync(d.sync), 'success');
          renderLiteBoosts(d);
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  document.getElementById('liteBoostsSendBtn').addEventListener('click', function () {
    const btn = document.getElementById('liteBoostsSendBtn');
    setBtnLoading(btn, true);
    callAdmin('liteBoosts.sendEmbeds', {}).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast('Embeds: ' + describeLiteBoostSync(d.sync), 'success');
          renderLiteBoosts(d);
      }
      else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  let vtData = null;
  let vtSeg = 'all';
  let vtTextType = 'all';
  let vtTextLimit = 150;
  const vtOpenRows = new Set();
  function vtLvl(avg) {
    return avg == null ? '' : avg < 5 ? 'vt-low' : avg < 7.5 ? 'vt-mid' : 'vt-high';
  }
  function vtAvg(list) {
    return list.length ? Math.round(list.reduce(function (a, b) { return a + b; }, 0) / list.length * 10) / 10 : null;
  }
  function vtItems() {
    const out = [];
    vtData.schema.sections.forEach(function (s) {
      s.items.forEach(function (it) { out.push({ id: it.id, label: it.label, section: s }); });
    });
    return out;
  }
  function vtFiltered() {
    const days = Number(document.getElementById('vtPeriod').value) || 0;
    const since = days ? Date.now() - days * 86400000 : 0;
    const pf = document.getElementById('vtProfileFilter').value;
    const pfKey = pf ? pf.split('|')[0] : '';
    const pfVal = pf ? pf.slice(pfKey.length + 1) : '';
    return vtData.votes.filter(function (v) {
      if (vtSeg === 'lite' && !v.lite) return false;
      if (vtSeg === 'regular' && v.lite) return false;
      if (vtSeg === 'signed' && !v.signedIn) return false;
      if (vtSeg === 'anon' && v.signedIn) return false;
      if (since && v.updatedAt < since) return false;
      if (pf && v.profile[pfKey] !== pfVal) return false;
      return true;
    });
  }
  function vtItemStats(votes) {
    const stats = {};
    vtItems().forEach(function (it) {
      const rs = [];
      const dist = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
      let add = 0, change = 0, remove = 0;
      votes.forEach(function (v) {
        const a = v.answers[it.id];
        if (!a) return;
        if (Number.isInteger(a.r)) {
          rs.push(a.r);
          dist[a.r - 1]++;
        }
        if (a.add) add++;
        if (a.change) change++;
        if (a.remove) remove++;
      });
      stats[it.id] = { item: it, avg: vtAvg(rs), count: rs.length, dist: dist, add: add, change: change, remove: remove, texts: add + change + remove };
    });
    return stats;
  }
  function vtVoterName(v) {
    if (v.anonymous || !v.name) return v.signedIn ? 'Anonymous (signed in)' : 'Anonymous';
    return v.name + (v.username ? ' (@' + v.username + ')' : '');
  }
  function vtBar(avg) {
    return '<div class="vt-bar"><div class="vt-bar-fill ' + vtLvl(avg) + '" style="width:' + (avg == null ? 0 : avg * 10) + '%"></div></div>';
  }
  function vtDist(dist) {
    const max = Math.max.apply(null, dist) || 1;
    return '<div class="vt-dist">' + dist.map(function (n, i) {
      return '<span class="' + vtLvl(i + 1 < 5 ? 1 : i + 1 < 8 ? 6 : 9) + '" style="height:' + Math.max(n ? 12 : 3, Math.round(n / max * 100)) + '%" title="' + (i + 1) + '/10: ' + n + ' vote' + (n === 1 ? '' : 's') + '"></span>';
    }).join('') + '</div>';
  }
  function vtRenderProfileFilter() {
    const sel = document.getElementById('vtProfileFilter');
    const cur = sel.value;
    sel.innerHTML = '<option value="">All players</option>' + vtData.schema.profile.map(function (q) {
      return '<optgroup label="' + escapeHtml(q.label) + '">' + q.options.map(function (o) {
        return '<option value="' + escapeHtml(q.id + '|' + o) + '">' + escapeHtml(o) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    sel.value = cur;
    const itemSel = document.getElementById('vtTextItem');
    const curItem = itemSel.value;
    itemSel.innerHTML = '<option value="">All items</option>' + vtData.schema.sections.map(function (s) {
      return '<optgroup label="' + escapeHtml(s.title) + '">' + s.items.map(function (it) {
        return '<option value="' + escapeHtml(it.id) + '">' + escapeHtml(it.label) + '</option>';
      }).join('') + '</optgroup>';
    }).join('');
    itemSel.value = curItem;
  }
  function vtRenderResults() {
    const votes = vtFiltered();
    const stats = vtItemStats(votes);
    const overall = stats.overall;
    const rec = votes.map(function (v) { return v.answers.recommend && v.answers.recommend.r; }).filter(Number.isInteger);
    const nps = rec.length ? Math.round((rec.filter(function (r) { return r >= 9; }).length - rec.filter(function (r) { return r <= 6; }).length) / rec.length * 100) : null;
    const renew = stats.lite_renew;
    const texts = Object.keys(stats).reduce(function (a, k) { return a + stats[k].texts; }, 0) + votes.reduce(function (a, v) { return a + Object.keys(v.final || {}).length; }, 0);
    const day = votes.filter(function (v) { return v.createdAt > Date.now() - 86400000; }).length;
    document.getElementById('vtStats').innerHTML = [
      [votes.length, 'Votes'],
      [votes.filter(function (v) { return v.lite; }).length, 'From Lite members'],
      [overall.avg == null ? '—' : overall.avg + '/10', 'Frost overall', vtLvl(overall.avg)],
      [nps == null ? '—' : (nps > 0 ? '+' : '') + nps, 'Recommend score (NPS)', nps == null ? '' : nps < 0 ? 'vt-low' : nps < 30 ? 'vt-mid' : 'vt-high'],
      [renew.avg == null ? '—' : renew.avg + '/10', 'Lite: would keep subscription', vtLvl(renew.avg)],
      [day, 'New in last 24h'],
      [texts, 'Written suggestions']
    ].map(function (c) {
      return '<div class="stat-card"><div class="num ' + (c[2] || '') + '">' + escapeHtml(String(c[0])) + '</div><div class="label">' + escapeHtml(c[1]) + '</div></div>';
    }).join('');
    const all = Object.keys(stats).map(function (k) { return stats[k]; });
    const minCount = all.some(function (s) { return s.count >= 3; }) ? 3 : 1;
    const focus = all.filter(function (s) { return s.count >= minCount; }).sort(function (a, b) { return a.avg - b.avg || b.count - a.count; }).slice(0, 10);
    const row = function (s, right) {
      return '<button type="button" class="vt-rank-row" data-item="' + escapeHtml(s.item.id) + '"><div class="vt-rank-main"><div class="vt-rank-label">' + escapeHtml(s.item.label) + '<span>' + escapeHtml(s.item.section.title) + '</span></div>' + vtBar(s.avg) + '</div><div class="vt-rank-val">' + right + '</div></button>';
    };
    document.getElementById('vtFocus').innerHTML = focus.length ? focus.map(function (s) {
      return row(s, '<b class="' + vtLvl(s.avg) + '">' + s.avg + '</b><small>' + s.count + ' rating' + (s.count === 1 ? '' : 's') + (s.texts ? ' · ' + s.texts + ' notes' : '') + '</small>');
    }).join('') : '<div class="vt-empty">No ratings yet.</div>';
    const hot = all.filter(function (s) { return s.texts > 0; }).sort(function (a, b) { return b.texts - a.texts; }).slice(0, 10);
    document.getElementById('vtHot').innerHTML = hot.length ? hot.map(function (s) {
      return row(s, '<b>' + s.texts + '</b><small>+' + s.add + ' · ~' + s.change + ' · −' + s.remove + '</small>');
    }).join('') : '<div class="vt-empty">No suggestions yet.</div>';
    document.getElementById('vtSections').innerHTML = vtData.schema.sections.map(function (sec) {
      const secStats = sec.items.map(function (it) { return stats[it.id]; });
      const allRs = [];
      votes.forEach(function (v) {
        sec.items.forEach(function (it) {
          const a = v.answers[it.id];
          if (a && Number.isInteger(a.r)) allRs.push(a.r);
        });
      });
      const voters = votes.filter(function (v) { return sec.items.some(function (it) { return v.answers[it.id]; }); }).length;
      const secAvg = vtAvg(allRs);
      return '<div class="vt-box"><div class="vt-sec-head"><h3>' + escapeHtml(sec.title) + (sec.lite ? ' <span class="vt-tag">Lite only</span>' : '') + '</h3><div class="vt-sec-avg ' + vtLvl(secAvg) + '">' + (secAvg == null ? '—' : secAvg + '/10') + '</div><span class="panel-sub">' + voters + ' voter' + (voters === 1 ? '' : 's') + ' answered</span></div>' +
        '<div class="table-wrap"><table class="data-table vt-table"><thead><tr><th>Item</th><th>Average</th><th>Spread 1–10</th><th>Ratings</th><th>Suggestions</th></tr></thead><tbody>' +
        secStats.map(function (s) {
          return '<tr><td>' + escapeHtml(s.item.label) + '</td><td><div class="vt-avg-cell"><b class="' + vtLvl(s.avg) + '">' + (s.avg == null ? '—' : s.avg) + '</b>' + vtBar(s.avg) + '</div></td><td>' + vtDist(s.dist) + '</td><td>' + s.count + '</td><td>' +
            (s.texts ? '<button type="button" class="btn-small vt-read-btn" data-item="' + escapeHtml(s.item.id) + '">Read ' + s.texts + '</button>' : '<span class="vt-muted">—</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }).join('');
    document.getElementById('vtProfile').innerHTML = vtData.schema.profile.map(function (q) {
      const answered = votes.filter(function (v) { return v.profile[q.id]; }).length;
      return '<div class="vt-profile-q"><div class="vt-profile-title">' + escapeHtml(q.label) + '</div>' + q.options.map(function (o) {
        const n = votes.filter(function (v) { return v.profile[q.id] === o; }).length;
        const pct = answered ? Math.round(n / answered * 100) : 0;
        return '<div class="vt-profile-row"><span>' + escapeHtml(o) + '</span><div class="vt-bar"><div class="vt-bar-fill" style="width:' + pct + '%"></div></div><b>' + n + '</b></div>';
      }).join('') + '</div>';
    }).join('');
    const status = document.getElementById('vtStatus');
    status.textContent = vtData.open ? 'Voting is open - new votes are accepted and logged to Discord.' : 'Voting is closed - the website shows a "voting is closed" message.';
    status.className = 'scamfilter-status ' + (vtData.open ? 'active' : 'off');
    document.getElementById('vtToggleBtn').querySelector('.btn-label').textContent = vtData.open ? 'Close voting' : 'Open voting';
  }
  function vtCollectTexts(votes) {
    const labels = {};
    vtItems().forEach(function (it) { labels[it.id] = it; });
    const out = [];
    votes.forEach(function (v) {
      Object.keys(v.answers).forEach(function (id) {
        const a = v.answers[id];
        const it = labels[id];
        if (!it) return;
        ['add', 'change', 'remove'].forEach(function (k) {
          if (a[k]) out.push({ type: k, itemId: id, label: it.label, section: it.section.title, text: a[k], r: a.r, vote: v });
        });
      });
      vtData.schema.final.forEach(function (q) {
        if (v.final[q.id]) out.push({ type: 'final', itemId: '', label: q.label, section: 'Final thoughts', text: v.final[q.id], r: null, vote: v });
      });
    });
    return out.sort(function (a, b) { return b.vote.updatedAt - a.vote.updatedAt; });
  }
  function vtRenderTexts() {
    const item = document.getElementById('vtTextItem').value;
    const q = document.getElementById('vtTextSearch').value.trim().toLowerCase();
    const list = vtCollectTexts(vtFiltered()).filter(function (t) {
      if (vtTextType !== 'all' && t.type !== vtTextType) return false;
      if (item && t.itemId !== item) return false;
      if (q && t.text.toLowerCase().indexOf(q) < 0 && t.label.toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    const typeLabel = { add: 'Add', change: 'Change', remove: 'Remove', final: 'Note' };
    document.getElementById('vtTextMeta').textContent = list.length + ' suggestion' + (list.length === 1 ? '' : 's') + ' match the filters.';
    document.getElementById('vtTexts').innerHTML = list.length ? list.slice(0, vtTextLimit).map(function (t) {
      return '<div class="vt-text-card"><div class="vt-text-head"><span class="vt-type vt-type-' + t.type + '">' + typeLabel[t.type] + '</span><b>' + escapeHtml(t.label) + '</b><span class="vt-muted">' + escapeHtml(t.section) + '</span>' +
        (t.r != null ? '<span class="vt-score ' + vtLvl(t.r) + '">' + t.r + '/10</span>' : '') + '</div><div class="vt-text-body">' + escapeHtml(t.text) + '</div>' +
        '<div class="vt-text-meta">' + escapeHtml(vtVoterName(t.vote)) + (t.vote.lite ? ' · Lite' : '') + ' · ' + escapeHtml(formatDateTime(t.vote.updatedAt)) + '</div></div>';
    }).join('') + (list.length > vtTextLimit ? '<button type="button" class="btn-small lb-more-btn" id="vtTextMore">Show more</button>' : '') : '<div class="vt-empty">Nothing here yet.</div>';
  }
  function vtVoteDetail(v) {
    let html = '<div class="vt-detail">';
    if (Object.keys(v.profile).length) html += '<div class="vt-detail-profile">' + vtData.schema.profile.filter(function (q) { return v.profile[q.id]; }).map(function (q) {
      return '<span class="vt-tag">' + escapeHtml(v.profile[q.id]) + '</span>';
    }).join('') + '</div>';
    vtData.schema.sections.forEach(function (sec) {
      const rows = sec.items.filter(function (it) { return v.answers[it.id]; });
      if (!rows.length) return;
      html += '<div class="vt-detail-sec"><h4>' + escapeHtml(sec.title) + '</h4>' + rows.map(function (it) {
        const a = v.answers[it.id];
        return '<div class="vt-detail-row"><span>' + escapeHtml(it.label) + '</span><b class="' + vtLvl(a.r) + '">' + (a.r == null ? '—' : a.r + '/10') + '</b></div>' +
          ['add', 'change', 'remove'].filter(function (k) { return a[k]; }).map(function (k) {
            return '<div class="vt-detail-text"><span class="vt-type vt-type-' + k + '">' + k + '</span>' + escapeHtml(a[k]) + '</div>';
          }).join('');
      }).join('') + '</div>';
    });
    vtData.schema.final.forEach(function (q) {
      if (v.final[q.id]) html += '<div class="vt-detail-sec"><h4>' + escapeHtml(q.label) + '</h4><div class="vt-detail-text">' + escapeHtml(v.final[q.id]) + '</div></div>';
    });
    return html + '</div>';
  }
  function vtRenderTable() {
    const votes = vtFiltered();
    const table = document.getElementById('vtTable');
    if (!votes.length) {
      table.innerHTML = '<tbody>' + emptyRow(8, 'No votes match the filters.') + '</tbody>';
      return;
    }
    table.innerHTML = '<thead><tr><th>Date</th><th>Voter</th><th>Lite</th><th>Overall</th><th>Recommend</th><th>Rated</th><th>Notes</th><th></th></tr></thead><tbody>' + votes.map(function (v) {
      const rated = Object.keys(v.answers).filter(function (k) { return Number.isInteger(v.answers[k].r); }).length;
      const notes = Object.keys(v.answers).reduce(function (a, k) { return a + ['add', 'change', 'remove'].filter(function (t) { return v.answers[k][t]; }).length; }, 0) + Object.keys(v.final).length;
      const o = v.answers.overall && v.answers.overall.r;
      const r = v.answers.recommend && v.answers.recommend.r;
      const open = vtOpenRows.has(v.id);
      return '<tr><td>' + escapeHtml(formatDateTime(v.updatedAt)) + (v.edits ? '<div class="vt-muted">edited ' + v.edits + '×</div>' : '') + '</td><td>' + escapeHtml(vtVoterName(v)) + '</td><td>' + (v.lite ? '<span class="vt-tag">Lite</span>' : '<span class="vt-muted">—</span>') + '</td>' +
        '<td><b class="' + vtLvl(o) + '">' + (o ? o + '/10' : '—') + '</b></td><td><b class="' + vtLvl(r) + '">' + (r ? r + '/10' : '—') + '</b></td><td>' + rated + '</td><td>' + notes + '</td>' +
        '<td class="vt-actions"><button type="button" class="btn-small vt-view-btn" data-id="' + escapeHtml(v.id) + '">' + (open ? 'Hide' : 'View') + '</button><button type="button" class="btn-small btn-danger vt-del-btn" data-id="' + escapeHtml(v.id) + '">Delete</button></td></tr>' +
        (open ? '<tr class="vt-detail-tr"><td colspan="8">' + vtVoteDetail(v) + '</td></tr>' : '');
    }).join('') + '</tbody>';
  }
  function vtRenderAll() {
    if (!vtData) return;
    vtRenderResults();
    vtRenderTexts();
    vtRenderTable();
  }
  function loadVoting() {
    return callAdmin('voting.overview', {}).then(function (d) {
      if (!d || !d.ok) return;
      vtData = d;
      vtRenderProfileFilter();
      vtRenderAll();
    });
  }
  function vtOpenTexts(itemId) {
    document.getElementById('vtTextItem').value = itemId || '';
    vtTextType = 'all';
    document.querySelectorAll('#vtTextType .filter-pill').forEach(function (p) { p.classList.toggle('active', p.dataset.type === 'all'); });
    vtTextLimit = 150;
    vtRenderTexts();
    selectTabFor(document.getElementById('vtTexts'));
  }
  document.getElementById('vtSegment').addEventListener('click', function (e) {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    vtSeg = pill.dataset.seg;
    this.querySelectorAll('.filter-pill').forEach(function (p) { p.classList.toggle('active', p === pill); });
    vtRenderAll();
  });
  document.getElementById('vtPeriod').addEventListener('change', vtRenderAll);
  document.getElementById('vtProfileFilter').addEventListener('change', vtRenderAll);
  document.getElementById('vtRefreshBtn').addEventListener('click', loadVoting);
  document.getElementById('vtTextType').addEventListener('click', function (e) {
    const pill = e.target.closest('.filter-pill');
    if (!pill) return;
    vtTextType = pill.dataset.type;
    vtTextLimit = 150;
    this.querySelectorAll('.filter-pill').forEach(function (p) { p.classList.toggle('active', p === pill); });
    vtRenderTexts();
  });
  document.getElementById('vtTextItem').addEventListener('change', function () {
    vtTextLimit = 150;
    vtRenderTexts();
  });
  document.getElementById('vtTextSearch').addEventListener('input', function () {
    vtTextLimit = 150;
    vtRenderTexts();
  });
  document.getElementById('vtTexts').addEventListener('click', function (e) {
    if (e.target.closest('#vtTextMore')) {
      vtTextLimit += 150;
      vtRenderTexts();
    }
  });
  document.getElementById('view-voting').addEventListener('click', function (e) {
    const jump = e.target.closest('.vt-rank-row, .vt-read-btn');
    if (jump) return vtOpenTexts(jump.dataset.item);
    const viewBtn = e.target.closest('.vt-view-btn');
    if (viewBtn) {
      if (vtOpenRows.has(viewBtn.dataset.id)) vtOpenRows.delete(viewBtn.dataset.id);
      else vtOpenRows.add(viewBtn.dataset.id);
      return vtRenderTable();
    }
    const delBtn = e.target.closest('.vt-del-btn');
    if (delBtn) {
      askConfirm('Delete this vote?', 'Removes it from the results for good. Use it for spam or joke votes.', {}, function () {
        return callAdmin('voting.delete', { id: delBtn.dataset.id }).then(function (d) {
          if (d && d.ok) {
            showToast('Vote deleted.', 'success');
            return loadVoting();
          }
          showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
        });
      });
    }
  });
  document.getElementById('vtToggleBtn').addEventListener('click', function () {
    if (!vtData) return;
    const btn = this;
    const next = !vtData.open;
    setBtnLoading(btn, true);
    callAdmin('voting.setOpen', { open: next }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        vtData.open = d.open;
        vtRenderResults();
        showToast(d.open ? 'Voting opened.' : 'Voting closed.', 'success');
      }
    });
  });
  document.getElementById('vtExportBtn').addEventListener('click', function () {
    if (!vtData) return;
    const items = vtItems();
    const cell = function (v) {
      const s = String(v == null ? '' : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const head = ['id', 'created', 'updated', 'voter', 'signedIn', 'lite'].concat(vtData.schema.profile.map(function (q) { return 'profile_' + q.id; }));
    items.forEach(function (it) { head.push(it.id, it.id + '_add', it.id + '_change', it.id + '_remove'); });
    vtData.schema.final.forEach(function (q) { head.push('final_' + q.id); });
    const rows = vtFiltered().map(function (v) {
      const r = [v.id, new Date(v.createdAt).toISOString(), new Date(v.updatedAt).toISOString(), vtVoterName(v), v.signedIn, v.lite].concat(vtData.schema.profile.map(function (q) { return v.profile[q.id] || ''; }));
      items.forEach(function (it) {
        const a = v.answers[it.id] || {};
        r.push(a.r == null ? '' : a.r, a.add || '', a.change || '', a.remove || '');
      });
      vtData.schema.final.forEach(function (q) { r.push(v.final[q.id] || ''); });
      return r;
    });
    const csv = [head].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'frost-vote-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  });

  const LINK_FILTER_FALLBACK_REPLIES = [
    "{user}, links to **{domain}** are not allowed in {channel}.",
    "{user}, your message was removed because **{domain}** links are blocked here.",
    "Heads up {user} — **{domain}** is on the blocked list for {channel}, so your message was deleted.",
    "{user}, please don't post **{domain}** links in this channel.",
    "{user}, **{domain}** isn't allowed here. Your message has been removed.",
    "Sorry {user}, sharing **{domain}** links isn't permitted in {channel}.",
    "{user}, that link to **{domain}** was taken down — this domain is blocked in {channel}.",
    "Not allowed here, {user}: **{domain}** links get removed automatically in {channel}."
  ];
  let linkFilterChannels = [];
  let linkFilterDefaults = LINK_FILTER_FALLBACK_REPLIES.slice();
  const LINK_FILTER_ERRORS = {
    invalid_channel: 'Pick a channel for every rule.',
    duplicate_channel: 'Each channel can only have one rule.',
    too_many_rules: 'Too many channels (max 50).',
    too_many_domains: 'Too many domains in one channel (max 200).'
  };
  function linkFilterChannelOptions(selected) {
    let html = '<option value="">Choose a channel…</option>';
    let found = !selected;
    linkFilterChannels.forEach(function (c) {
      if (c.id === selected) found = true;
      html += '<option value="' + escapeHtml(c.id) + '"' + (c.id === selected ? ' selected' : '') + '>#' + escapeHtml(c.name) + (c.parent ? ' · ' + escapeHtml(c.parent) : '') + '</option>';
    });
    if (!found) html += '<option value="' + escapeHtml(selected) + '" selected>Unknown channel (' + escapeHtml(selected) + ')</option>';
    return html;
  }
  function addLinkFilterRule(rule) {
    const r = rule || { channelId: '', domains: [], alert: true, enabled: true };
    const card = document.createElement('div');
    card.className = 'autoreply-form linkfilter-rule';
    card.innerHTML =
      '<div class="form-field-row">' +
        '<div class="form-field"><label>Channel</label><select class="text-input lf-channel">' + linkFilterChannelOptions(r.channelId) + '</select></div>' +
        '<div class="form-field"><label>Blocked domains <span class="optional-tag">(one per line, e.g. youtube.com)</span></label>' +
          '<textarea class="text-input lf-domains" rows="4" placeholder="youtube.com&#10;tiktok.com">' + escapeHtml((r.domains || []).join('\n')) + '</textarea></div>' +
      '</div>' +
      '<div class="autoreply-options">' +
        '<label class="check-row"><input type="checkbox" class="lf-enabled"' + (r.enabled !== false ? ' checked' : '') + '/><span>Filter on</span></label>' +
        '<label class="check-row"><input type="checkbox" class="lf-alert"' + (r.alert !== false ? ' checked' : '') + '/><span>Post an alert in the channel</span></label>' +
        '<button type="button" class="btn-small danger lf-remove">Remove</button>' +
      '</div>';
    card.querySelector('.lf-remove').addEventListener('click', function () {
        card.remove();
    });
    document.getElementById('linkFilterRules').appendChild(card);
  }
  function renderLinkFilter(d) {
    linkFilterChannels = d.channels || [];
    linkFilterDefaults = d.defaultReplies && d.defaultReplies.length ? d.defaultReplies : LINK_FILTER_FALLBACK_REPLIES.slice();
    const list = document.getElementById('linkFilterRules');
    list.innerHTML = '';
    (d.rules || []).forEach(addLinkFilterRule);
    document.getElementById('linkFilterReplies').value = (d.replies && d.replies.length ? d.replies : linkFilterDefaults).join('\n');
    const active = (d.rules || []).filter(function (r) { return r.enabled && r.domains.length; }).length;
    document.getElementById('linkFilterMeta').textContent = (d.rules || []).length
      ? active + ' of ' + d.rules.length + ' channel' + (d.rules.length === 1 ? '' : 's') + ' actively filtered'
      : 'No channels filtered yet. Add one below.';
  }
  function loadLinkFilter() {
    return callAdmin('linkFilter.overview', {}).then(function (d) {
      if (d && d.ok) renderLinkFilter(d);
      else {
          const repliesEl = document.getElementById('linkFilterReplies');
          if (!repliesEl.value.trim()) repliesEl.value = LINK_FILTER_FALLBACK_REPLIES.join('\n');
          if (d && d.error) showToast('Could not load the link filter: ' + d.error, 'error');
      }
    });
  }
  document.getElementById('linkFilterAddBtn').addEventListener('click', function () {
    addLinkFilterRule(null);
  });
  document.getElementById('linkFilterResetRepliesBtn').addEventListener('click', function () {
    document.getElementById('linkFilterReplies').value = linkFilterDefaults.join('\n');
  });
  document.getElementById('linkFilterSaveBtn').addEventListener('click', function () {
    const btn = document.getElementById('linkFilterSaveBtn');
    const rules = Array.prototype.map.call(document.querySelectorAll('#linkFilterRules .linkfilter-rule'), function (card) {
      return {
        channelId: card.querySelector('.lf-channel').value,
        domains: card.querySelector('.lf-domains').value.split(/[\n,]+/).map(function (s) { return s.trim(); }).filter(Boolean),
        enabled: card.querySelector('.lf-enabled').checked,
        alert: card.querySelector('.lf-alert').checked
      };
    });
    if (rules.some(function (r) { return !r.channelId; })) {
        showToast(LINK_FILTER_ERRORS.invalid_channel, 'error');
        return;
    }
    const replies = document.getElementById('linkFilterReplies').value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    setBtnLoading(btn, true);
    callAdmin('linkFilter.save', { rules: rules, replies: replies }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
          showToast('Link filter saved.', 'success');
          renderLinkFilter(d);
      }
      else showToast(LINK_FILTER_ERRORS[d && d.error] || ('Failed: ' + (d && d.error || 'unknown error')), 'error');
    });
  });
  const LB_BAN_ICON = '<svg class="lb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="4.9" y1="4.9" x2="19.1" y2="19.1"/></svg>';
  const LB_UNBAN_ICON = '<svg class="lb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>';
  const LB_ERRORS = {
    missing_identifier: 'Fill in at least one identifier.',
    missing_reason: 'Enter a reason.',
    invalid_discordId: 'That Discord ID is not valid.',
    invalid_hwid: 'A hardware ID is 64 hex characters.',
    invalid_ip: 'That IP address is not valid.',
    invalid_mcUuid: 'That Minecraft UUID is not valid.',
    invalid_duration: 'Duration must be between 1 and 3650 days.',
    sheets_unavailable: 'Google Sheets did not answer. Try again in a minute.',
    busy: 'Google Sheets is busy. Try again in a moment.'
  };
  function lbShortHwid(h) {
    return h ? h.slice(0, 12) + '…' + h.slice(-6) : '—';
  }
  function lbExpires(ms) {
    return ms ? formatDateTime(ms) : 'Permanent';
  }
  function lbBanPill(banned, ban) {
    if (!banned) return '<span class="pill accepted">not banned</span>';
    return '<span class="pill banned" title="' + escapeHtml((ban && ban.reason) || '') + '">banned' + (ban && ban.expiresAt ? ' until ' + escapeHtml(formatDateTime(ban.expiresAt)) : '') + '</span>';
  }
  function lbBanBtn(attrs, label) {
    return '<button type="button" class="btn-small danger lb-ban-btn"' + attrs + '>' + LB_BAN_ICON + '<span>' + escapeHtml(label) + '</span></button>';
  }
  function lbanAttr(k, v) {
    return v ? ' data-' + k + '="' + escapeHtml(v) + '"' : '';
  }
  function renderLbResults(d) {
    const box = document.getElementById('lbResults');
    if (!d || !d.ok) {
      box.innerHTML = '<div class="lb-empty">' + escapeHtml(LB_ERRORS[d && d.error] || ('Search failed: ' + ((d && d.error) || 'unknown error'))) + '</div>';
      return;
    }
    if (!d.accounts.length) {
      box.innerHTML = '<div class="lb-empty">Nobody matches "' + escapeHtml(d.query) + '". Players only show up after they open the launcher or start the game.</div>';
      return;
    }
    box.innerHTML = d.accounts.map(function (a) {
      const title = a.discordId ? userLink(a.discordId, a.discordName || a.discordId) : 'Not signed in';
      const devices = a.devices.map(function (dv) {
        return '<div class="lb-line"><span class="mono" title="' + escapeHtml(dv.hwid) + '">' + escapeHtml(lbShortHwid(dv.hwid)) + '</span>' +
          '<span class="lb-sub">' + escapeHtml((dv.ips && dv.ips[0]) || 'no IP') + ' · seen ' + escapeHtml(formatRelative(dv.lastSeen)) + '</span>' +
          lbBanPill(dv.banned, dv.ban) + (dv.banned ? '' : lbBanBtn(lbanAttr('hwid', dv.hwid), 'Ban PC')) + '</div>';
      }).join('') || '<div class="lb-sub">No PC recorded yet.</div>';
      const ips = a.ips.map(function (ip) {
        const state = ip.banned ? '<span class="pill banned">banned</span>' : (ip.seenWithBanned ? '<span class="pill pending" title="Only blocks downloads from the website">seen with a banned player</span>' : '');
        return '<div class="lb-line"><span class="mono">' + escapeHtml(ip.ip) + '</span>' + state + '</div>';
      }).join('') || '<div class="lb-sub">No IP recorded.</div>';
      const mc = a.mcAccounts.map(function (m) {
        return '<div class="lb-line"><span>' + escapeHtml(m.name || 'Unknown name') + '</span><span class="mono lb-sub">' + escapeHtml(m.uuid) + '</span>' + (m.banned ? '<span class="pill banned">banned</span>' : '') + '</div>';
      }).join('') || '<div class="lb-sub">No Minecraft account linked.</div>';
      const allHwids = a.devices.map(function (dv) { return dv.hwid; }).filter(Boolean).join(', ');
      const allIps = a.ips.map(function (ip) { return ip.ip; }).filter(Boolean).join(', ');
      const allMc = a.mcAccounts.map(function (m) { return m.uuid; }).filter(Boolean).join(', ');
      const actions = a.banned ? '' : lbBanBtn(lbanAttr('discord', a.discordId) + lbanAttr('hwid', allHwids) + lbanAttr('ip', allIps) + lbanAttr('mc', allMc) + ' data-player="1"', 'Ban Player');
      return '<div class="app-card lb-card">' +
        '<div class="app-card-head"><div class="app-card-user">' + (a.discordId ? '<img class="app-card-avatar" src="' + avatarUrl(a.discordId, a.discordAvatar || null) + '" alt=""/>' : '') + title + '</div>' +
        (a.discordId ? '<span class="app-card-meta">' + escapeHtml(a.discordId) + '</span>' : '') + lbBanPill(a.banned, a.ban) +
        '<div class="app-card-actions">' + actions + '</div></div>' +
        (a.banned && a.ban && a.ban.reason ? '<div class="lb-sub lb-reason">Reason: ' + escapeHtml(a.ban.reason) + '</div>' : '') +
        '<div class="lb-grid"><div><div class="app-card-q">PCs</div>' + devices + '</div><div><div class="app-card-q">IP addresses</div>' + ips + '</div><div><div class="app-card-q">Minecraft</div>' + mc + '</div></div>' +
        '<div class="app-card-meta lb-seen">First seen ' + escapeHtml(formatDateTime(a.firstSeen)) + ' · last seen ' + escapeHtml(formatRelative(a.lastSeen)) + '</div>' +
      '</div>';
    }).join('');
    box.querySelectorAll('.lb-ban-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        openLbBanModal({ discordId: btn.dataset.discord || '', hwid: btn.dataset.hwid || '', ip: btn.dataset.ip || '', mcUuid: btn.dataset.mc || '' });
      });
    });
  }
  function runLbSearch() {
    const query = document.getElementById('lbSearchInput').value.trim();
    if (!query) return Promise.resolve();
    const btn = document.getElementById('lbSearchBtn');
    setBtnLoading(btn, true);
    return callAdmin('launcherBans.search', { query: query }).then(function (d) {
      setBtnLoading(btn, false);
      renderLbResults(d);
    });
  }
  function lbTargetCell(b) {
    const parts = [];
    b.discordIds.forEach(function (u) {
        parts.push('<div>' + userLink(u.id, u.name || u.id) + '</div>');
    });
    b.hwids.forEach(function (h) {
        parts.push('<div class="mono" title="' + escapeHtml(h) + '">PC ' + escapeHtml(lbShortHwid(h)) + '</div>');
    });
    b.ips.forEach(function (ip) {
        parts.push('<div class="mono">IP ' + escapeHtml(ip) + '</div>');
    });
    b.mcUuids.forEach(function (u) {
        parts.push('<div class="mono" title="' + escapeHtml(u) + '">MC ' + escapeHtml(b.minecraftName || u) + '</div>');
    });
    if (b.reach && (b.reach.discordIds > b.discordIds.length || b.reach.hwids > b.hwids.length)) {
        parts.push('<div class="lb-sub">reaches ' + b.reach.discordIds + ' Discord, ' + b.reach.hwids + ' PC, ' + b.reach.mcUuids + ' Minecraft</div>');
    }
    return parts.join('');
  }
  const TRIAL_VERDICT_LABELS = { good: 'Good', partial: 'With remarks', bad: 'Poor' };
  const TRIAL_ERRORS = { already_extended: 'This trial was already extended once.', insufficient_rank: 'Your rank is too low to promote this member.', insufficient_permission: 'Only senior staff can do this.', bad_mentor: 'Pick a STAFF+ member who is not on trial.', not_trial: 'This trial is no longer active.', cannot_review_self: "You can't review your own trial." };
  let trialMentors = [];
  function trialDate(ms) {
    return ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—';
  }
  function trialChecks(p) {
    return '<ul class="tr-checks">' + p.checks.map(function (c) {
      return '<li class="' + (c.ok ? 'is-ok' : '') + '"><span class="tr-check-dot" aria-hidden="true"></span><span class="tr-check-label">' + escapeHtml(c.label) + '</span><span class="tr-check-val mono">' + escapeHtml(c.value) + '</span></li>';
    }).join('') + '</ul>';
  }
  function trialTickets(t, active) {
    const counted = t.tickets.filter(function (x) { return x.counted; });
    if (!counted.length) return '<p class="tr-empty">No solved tickets yet.</p>';
    return '<div class="tr-tickets">' + counted.map(function (x) {
      const verdict = x.verdict ? '<span class="tr-verdict tr-verdict--' + x.verdict + '">' + TRIAL_VERDICT_LABELS[x.verdict] + '</span>' : '<span class="tr-verdict">Not reviewed</span>';
      const actions = active && !x.verdict ? '<span class="tr-review">' + ['good', 'partial', 'bad'].map(function (v) {
        return '<button type="button" class="btn-small tr-review-btn" data-id="' + escapeHtml(t.discordId) + '" data-channel="' + escapeHtml(x.channelId) + '" data-verdict="' + v + '">' + TRIAL_VERDICT_LABELS[v] + '</button>';
      }).join('') + '</span>' : '';
      return '<div class="tr-ticket"><span class="mono">#' + escapeHtml(x.name) + '</span><span class="tr-sub">' + escapeHtml(formatRelative(x.closedAt)) + ' · ' + x.trialMessages + ' msgs</span>' + verdict + actions + (x.note ? '<div class="tr-note">' + escapeHtml(x.note) + '</div>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function trialCard(t) {
    const active = t.status === 'active';
    const p = t.progress;
    const done = p ? p.checks.filter(function (c) { return c.ok; }).length : 0;
    const mentorOpts = '<option value="">No mentor</option>' + trialMentors.map(function (m) {
      return '<option value="' + escapeHtml(m.id) + '"' + (t.mentor && t.mentor.id === m.id ? ' selected' : '') + '>' + escapeHtml(m.name) + '</option>';
    }).join('');
    const statusPill = active ? (t.request === 'ready' ? '<span class="pill accepted">ready</span>' : t.request === 'expired' ? '<span class="pill pending">time is up</span>' : '<span class="pill">in trial</span>') : '<span class="pill ' + (t.status === 'promoted' ? 'accepted' : 'denied') + '">' + escapeHtml(t.status) + '</span>';
    let html = '<article class="tr-card' + (t.request ? ' has-request' : '') + '">' +
      '<header class="tr-head"><img class="tr-avatar" src="' + avatarUrl(t.discordId, t.avatar || null) + '" alt=""/>' +
      '<div class="tr-who"><strong>' + escapeHtml(t.displayName || t.username) + '</strong><span class="tr-sub">@' + escapeHtml(t.username) + (t.legacy ? ' · started before the trial system' : '') + '</span></div>' + statusPill + '</header>';
    if (active && p) {
      html += '<div class="tr-meta"><div><span>Day</span><strong>' + p.days + '</strong></div><div><span>Ends</span><strong>' + trialDate(p.deadline) + (t.extendedUntil ? ' (extended)' : '') + '</strong></div><div><span>Goals</span><strong>' + done + ' / ' + p.checks.length + '</strong></div>' +
        '<div class="tr-mentor"><span>Mentor</span><select class="tr-mentor-select" data-id="' + escapeHtml(t.discordId) + '">' + mentorOpts + '</select></div></div>' +
        '<div class="tr-bar"><span style="width:' + Math.round(done / p.checks.length * 100) + '%"></span></div>' + trialChecks(p);
      if (t.extendNote) html += '<p class="tr-note"><strong>Extension focus:</strong> ' + escapeHtml(t.extendNote) + '</p>';
      html += '<details class="tr-more"><summary>Tickets (' + t.tickets.filter(function (x) { return x.counted; }).length + ') · drafts ' + t.drafts.approved + ' sent, ' + t.drafts.returned + ' returned, ' + t.drafts.pending + ' waiting</summary>' + trialTickets(t, true) + '</details>' +
        '<div class="tr-actions"><button type="button" class="btn-small success tr-decide" data-id="' + escapeHtml(t.discordId) + '" data-decision="promote">Promote to Staff</button>' +
        '<button type="button" class="btn-small tr-decide" data-id="' + escapeHtml(t.discordId) + '" data-decision="extend"' + (t.extendedUntil ? ' disabled title="Already extended once"' : '') + '>Extend 7 days</button>' +
        '<button type="button" class="btn-small danger tr-decide" data-id="' + escapeHtml(t.discordId) + '" data-decision="remove">End trial</button></div>';
    } else {
      html += '<p class="tr-sub">Started ' + trialDate(t.startedAt) + ' · ' + (t.decidedAt ? 'decided ' + trialDate(t.decidedAt) : '') + (t.decisionNote ? ' · ' + escapeHtml(t.decisionNote) : '') + '</p>';
    }
    return html + '</article>';
  }
  function loadTrials() {
    return callAdmin('trials.list', {}).then(function (d) {
      const reqEl = document.getElementById('trialsRequests');
      const actEl = document.getElementById('trialsActive');
      const histEl = document.getElementById('trialsHistory');
      if (!d || !d.ok) {
        actEl.innerHTML = '<p class="tr-empty">Could not load trials: ' + escapeHtml((d && d.error) || 'unknown error') + '</p>';
        return;
      }
      trialMentors = d.mentors || [];
      const r = d.rules;
      document.getElementById('trialsRules').textContent = 'At least ' + r.minDays + ' days, at most ' + r.maxDays + '. Goals: quiz ' + r.quizPass + '%, ' + r.drafts + ' approved drafts, ' + r.tickets + ' tickets, ' + r.quality + '% quality (' + r.minReviewed + '+ reviewed), ' + r.reps + ' reps, ' + r.activeDaysPerWeek + '+ active days every week, no warnings.';
      const active = d.trials.filter(function (t) { return t.status === 'active'; });
      const requests = active.filter(function (t) { return t.request; });
      const others = active.filter(function (t) { return !t.request; });
      const past = d.trials.filter(function (t) { return t.status !== 'active'; });
      reqEl.innerHTML = requests.map(trialCard).join('') || '<p class="tr-empty">Nothing waiting.</p>';
      actEl.innerHTML = others.map(trialCard).join('') || '<p class="tr-empty">No other active trials.</p>';
      histEl.innerHTML = past.map(trialCard).join('') || '<p class="tr-empty">No finished trials yet.</p>';
      document.getElementById('trialsHistorySummary').textContent = 'Finished trials (' + past.length + ')';
      const badge = document.getElementById('badgeTrials');
      badge.textContent = requests.length;
      badge.style.display = requests.length ? '' : 'none';
      wireTrials();
    });
  }
  function trialResult(r, okText) {
    if (r && r.ok) {
      showToast(okText, 'success');
      loadTrials();
    } else {
      showToast(TRIAL_ERRORS[r && r.error] || ('Failed: ' + ((r && r.error) || 'unknown error')), 'error');
    }
  }
  function wireTrials() {
    document.querySelectorAll('#view-trials .tr-decide').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const id = btn.dataset.id;
        const decision = btn.dataset.decision;
        const copy = {
          promote: ['Promote to Staff?', 'The trial role is removed and they become full Staff. They get a DM.', { tone: 'primary', okLabel: 'Promote', reason: true }],
          extend: ['Extend the trial by 7 days?', 'Write what they should focus on. They see it in their DM. A trial can be extended only once.', { tone: 'primary', okLabel: 'Extend', reason: true, requireReason: true }],
          remove: ['End this trial?', 'Their staff roles are removed and they can apply again in 30 days. Your feedback is sent to them.', { okLabel: 'End trial', reason: true, requireReason: true }]
        }[decision];
        askConfirm(copy[0], copy[1], copy[2], function (note) {
          return callAdmin('trials.decide', { discordId: id, decision: decision, note: note }).then(function (r) {
            trialResult(r, decision === 'promote' ? 'Promoted to Staff.' : decision === 'extend' ? 'Trial extended.' : 'Trial ended.');
          });
        });
      });
    });
    document.querySelectorAll('#view-trials .tr-review-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const send = function (note) {
          return callAdmin('trials.review', { discordId: btn.dataset.id, channelId: btn.dataset.channel, verdict: btn.dataset.verdict, note: note || '' }).then(function (r) { trialResult(r, 'Review saved.'); });
        };
        if (btn.dataset.verdict === 'good') return send('');
        askConfirm('Review: ' + TRIAL_VERDICT_LABELS[btn.dataset.verdict], 'Write short feedback. The trial gets it in their DMs.', { tone: 'primary', okLabel: 'Save review', reason: true, requireReason: true }, send);
      });
    });
    document.querySelectorAll('#view-trials .tr-mentor-select').forEach(function (sel) {
      sel.addEventListener('change', function () {
        if (!sel.value) return;
        callAdmin('trials.setMentor', { discordId: sel.dataset.id, mentorId: sel.value }).then(function (r) { trialResult(r, 'Mentor changed.'); });
      });
    });
  }
  let mtState = null;
  let mtSession = null;
  let mtPicks = {};
  function mtShow(id) {
    ['mtLoading', 'mtDash', 'mtQuiz', 'mtResult'].forEach(function (k) { document.getElementById(k).hidden = k !== id; });
  }
  function mtEl(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function mtFeedItem(name, date, tagText, tagCls, note) {
    const row = mtEl('div', 'mt-feed-item');
    const head = mtEl('div', 'mt-feed-head');
    head.appendChild(mtEl('strong', '', '#' + name));
    head.appendChild(mtEl('span', 'tr-sub', trialDate(date)));
    head.appendChild(mtEl('span', 'tr-verdict' + (tagCls ? ' tr-verdict--' + tagCls : ''), tagText));
    row.appendChild(head);
    if (note) row.appendChild(mtEl('p', 'mt-text', note));
    return row;
  }
  function loadMyTrial() {
    mtShow('mtLoading');
    return callAdmin('trial.me', {}).then(function (s) {
      if (!s || !s.ok || s.status !== 'active') {
        document.getElementById('mtLoading').innerHTML = '<p class="tr-empty">' + escapeHtml(s && s.status === 'promoted' ? 'You finished your trial. Welcome to the Staff Team!' : "You don't have an active trial.") + '</p>';
        return;
      }
      mtState = s;
      const p = s.progress;
      document.getElementById('mtDay').textContent = p.days;
      document.getElementById('mtEnds').textContent = trialDate(p.deadline) + (s.extended ? ' (extended)' : '');
      document.getElementById('mtGoals').textContent = p.checks.filter(function (c) { return c.ok; }).length + ' of ' + p.checks.length;
      document.getElementById('mtMentor').textContent = s.mentor ? s.mentor.name : 'Being assigned';
      const banner = document.getElementById('mtBanner');
      banner.hidden = !(s.request || s.extendNote);
      banner.className = 'mt-banner' + (s.request === 'ready' ? ' is-ready' : '');
      banner.textContent = s.request === 'ready' ? 'You met every goal. Senior staff are deciding on your promotion.' : s.request === 'expired' ? 'Your trial time is up. Senior staff will decide what happens next.' : s.extendNote ? 'Your trial was extended. Focus on: ' + s.extendNote : '';
      document.getElementById('mtGoalsList').innerHTML = trialChecks(p).replace(/^<ul class="tr-checks">|<\/ul>$/g, '');
      const q = s.quiz;
      const qBtn = document.getElementById('mtQuizStart');
      if (q.passedAt) {
        document.getElementById('mtQuizText').textContent = 'Passed with ' + q.best + '%. You can claim tickets.';
        qBtn.style.display = 'none';
      } else {
        document.getElementById('mtQuizText').textContent = q.questions + ' questions about how we work as staff. You need ' + q.pass + '% to pass and you can try as many times as you need. Until you pass, you can read tickets but not claim them.' + (q.attempts ? ' Your best so far: ' + q.best + '%.' : '');
        qBtn.style.display = '';
        qBtn.textContent = q.session ? 'Continue the quiz' : q.attempts ? 'Try again' : 'Start the quiz';
      }
      const tickets = document.getElementById('mtTickets');
      tickets.innerHTML = '';
      if (!s.tickets.length) tickets.appendChild(mtEl('p', 'tr-empty', "Tickets you solve show up here with your mentor's review."));
      s.tickets.forEach(function (t) { tickets.appendChild(mtFeedItem(t.name, t.closedAt, t.verdict ? TRIAL_VERDICT_LABELS[t.verdict] : 'Waiting for review', t.verdict, t.note)); });
      const drafts = document.getElementById('mtDrafts');
      drafts.innerHTML = '';
      if (!s.drafts.length) drafts.appendChild(mtEl('p', 'tr-empty', 'No drafts yet.'));
      s.drafts.forEach(function (d) { drafts.appendChild(mtFeedItem(d.ticketName, d.createdAt, d.status === 'approved' ? 'Sent' : d.status === 'returned' ? 'Returned' : 'Waiting', d.status === 'approved' ? 'good' : d.status === 'returned' ? 'partial' : '', d.note)); });
      mtShow('mtDash');
    });
  }
  function mtUpdateCount() {
    const done = Object.keys(mtPicks).length;
    document.getElementById('mtQuizCount').textContent = done + ' of ' + mtSession.questions.length + ' answered';
    document.getElementById('mtQuizSubmit').disabled = done < mtSession.questions.length;
  }
  function mtRenderQuiz() {
    const form = document.getElementById('mtQuizForm');
    form.innerHTML = '';
    document.getElementById('mtQuizIntro').textContent = 'Pick the best answer for each question. You need ' + mtState.quiz.pass + '% to pass.';
    mtSession.questions.forEach(function (q, i) {
      const fs = mtEl('fieldset', 'mt-question');
      fs.appendChild(mtEl('legend', '', (i + 1) + '. ' + q.q));
      q.options.forEach(function (o, k) {
        const lab = mtEl('label', 'mt-option');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = q.qid;
        input.value = o.id;
        input.addEventListener('change', function () {
          mtPicks[q.qid] = o.id;
          mtUpdateCount();
        });
        lab.appendChild(input);
        lab.appendChild(mtEl('span', 'mt-option-key', String.fromCharCode(65 + k)));
        lab.appendChild(mtEl('span', '', o.text));
        fs.appendChild(lab);
      });
      form.appendChild(fs);
    });
    mtUpdateCount();
    mtShow('mtQuiz');
  }
  function mtStartQuiz() {
    if (mtState.quiz.session) {
      mtSession = mtState.quiz.session;
      mtPicks = {};
      return mtRenderQuiz();
    }
    const btn = document.getElementById('mtQuizStart');
    btn.disabled = true;
    callAdmin('trial.quizStart', {}).then(function (r) {
      btn.disabled = false;
      if (!r || !r.ok) return showToast(r && r.error === 'quiz_unavailable' ? 'The quiz is not available right now.' : "Couldn't start the quiz.", 'error');
      mtSession = r.session;
      mtState.quiz.session = r.session;
      mtPicks = {};
      mtRenderQuiz();
    });
  }
  function mtSubmitQuiz() {
    const btn = document.getElementById('mtQuizSubmit');
    if (btn.disabled) return;
    btn.disabled = true;
    callAdmin('trial.quizSubmit', { sessionId: mtSession.id, answers: mtPicks }).then(function (r) {
      if (!r || !r.ok) {
        if (r && r.error === 'no_session') return loadMyTrial();
        btn.disabled = false;
        return showToast("Couldn't submit your answers. Please try again.", 'error');
      }
      mtState.quiz.session = null;
      const res = document.getElementById('mtResult');
      res.classList.toggle('is-pass', r.passed);
      res.classList.toggle('is-fail', !r.passed);
      document.getElementById('mtScorePct').textContent = r.percent + '%';
      document.getElementById('mtScoreCount').textContent = r.correct + ' of ' + r.total + ' correct';
      document.getElementById('mtResultTitle').textContent = r.passed ? 'Quiz passed' : 'Not quite yet';
      document.getElementById('mtResultText').textContent = r.passed ? 'You can claim tickets now. Go help some players!' : 'You need ' + r.pass + '% to pass. Read the answers below and try again, the next quiz has different questions.';
      const wrong = document.getElementById('mtWrong');
      wrong.innerHTML = '';
      r.wrong.forEach(function (w) {
        const item = mtEl('div', 'mt-wrong-item');
        item.appendChild(mtEl('strong', '', w.q));
        item.appendChild(mtEl('p', 'mt-wrong-picked', 'Your answer: ' + (w.picked || '—')));
        item.appendChild(mtEl('p', 'mt-wrong-right', 'Correct: ' + w.correct));
        wrong.appendChild(item);
      });
      const actions = document.getElementById('mtResultActions');
      actions.innerHTML = '';
      const back = mtEl('button', r.passed ? 'btn-primary' : 'btn-small', 'Back to your trial');
      back.type = 'button';
      back.addEventListener('click', loadMyTrial);
      actions.appendChild(back);
      if (!r.passed) {
        const again = mtEl('button', 'btn-primary', 'Try again');
        again.type = 'button';
        again.addEventListener('click', mtStartQuiz);
        actions.appendChild(again);
      }
      mtShow('mtResult');
    });
  }
  document.getElementById('mtQuizStart').addEventListener('click', mtStartQuiz);
  document.getElementById('mtQuizBack').addEventListener('click', function () { mtShow('mtDash'); });
  document.getElementById('mtQuizSubmit').addEventListener('click', mtSubmitQuiz);
  function loadLauncherBans() {
    return callAdmin('launcherBans.list', {}).then(function (d) {
      const meta = document.getElementById('lbMeta');
      const table = document.getElementById('lbTable');
      if (!d || !d.ok) {
        meta.textContent = 'Could not load bans: ' + ((d && d.error) || 'unknown error');
        return;
      }
      const active = d.bans.filter(function (b) { return b.status === 'active'; }).length;
      meta.textContent = active + ' active ban' + (active === 1 ? '' : 's') + (d.stale ? ' · Google Sheets did not answer, showing the last saved list' : '');
      const rows = d.bans.map(function (b) {
        const pill = b.status === 'active' ? '<span class="pill banned">active</span>' : '<span class="pill denied">expired</span>';
        return '<tr><td>' + lbBanIdChip(b.banId) + '</td><td>' + lbTargetCell(b) + '</td><td style="max-width:280px;">' + escapeHtml(b.reason || '—') + (b.note ? '<div class="lb-sub">' + escapeHtml(b.note) + '</div>' : '') + '</td>' +
          '<td>' + escapeHtml(b.bannedBy || 'Sheet') + '</td><td>' + pill + '</td><td class="mono">' + escapeHtml(lbExpires(b.expiresAt)) + '</td><td class="mono">' + escapeHtml(formatRelative(b.bannedAt)) + '</td>' +
          '<td><button type="button" class="btn-small lb-unban-btn" data-ban-id="' + escapeHtml(b.banId) + '">' + LB_UNBAN_ICON + '<span>' + (b.status === 'active' ? 'Unban' : 'Remove') + '</span></button></td></tr>';
      }).join('') || emptyRow(8, 'No launcher bans.');
      table.innerHTML = '<thead><tr><th>Ban ID</th><th>Banned</th><th>Reason</th><th>Banned by</th><th>Status</th><th>Expires</th><th>Issued</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
      wireLbCopy(table);
      table.querySelectorAll('.lb-unban-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const id = btn.dataset.banId;
          askConfirm('Lift this ban?', 'The player can use the launcher and start the game again right away. The row stays in the sheet, marked inactive.', { tone: 'primary', okLabel: 'Unban' }, function () {
            return callAdmin('launcherBans.remove', { banId: id }).then(function (r) {
              if (r && r.ok) {
                  showToast('Ban lifted.', 'success');
                  loadLauncherBans();
                  if (document.getElementById('lbSearchInput').value.trim()) runLbSearch();
              }
              else showToast(LB_ERRORS[r && r.error] || ('Failed: ' + ((r && r.error) || 'unknown error')), 'error');
            });
          });
        });
      });
    });
  }
  const LB_COPY_ICON = '<svg class="lb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="12" height="12" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  const LB_DENY_ICON = '<svg class="lb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" width="13" height="13" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';
  const LB_APPEAL_ERRORS = {
    not_found: 'That appeal no longer exists.',
    not_pending: 'Someone already decided this appeal.',
    invalid_decision: 'Unknown decision.',
    sheets_unavailable: 'Google Sheets did not answer. Try again in a minute.',
    busy: 'Google Sheets is busy. Try again in a moment.'
  };
  function lbBanIdChip(banId) {
    if (!banId) return '<span class="lb-sub">—</span>';
    return '<span class="lb-banid"><span class="mono">' + escapeHtml(banId) + '</span><button type="button" class="lb-copy-btn" data-lb-copy="' + escapeHtml(banId) + '" title="Copy Ban ID" aria-label="Copy Ban ID">' + LB_COPY_ICON + '</button></span>';
  }
  function wireLbCopy(root) {
    root.querySelectorAll('[data-lb-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        copyText(btn.getAttribute('data-lb-copy')).then(function () {
            showToast('Ban ID copied.', 'success');
        }, function () {
            showToast('Could not copy.', 'error');
        });
      });
    });
  }
  const LB_APPEAL_PILL = { pending: 'pending', denied: 'denied', unbanned: 'accepted' };
  function renderLbAppealCard(a) {
    const ban = a.ban;
    const who = a.discordId ? userLink(a.discordId, a.discordName || a.discordId) : escapeHtml(a.discordName || 'Unknown');
    const banLine = ban
      ? '<div class="lb-sub">Ban reason: <span class="lb-appeal-banreason">' + escapeHtml(ban.reason || '—') + '</span></div><div class="lb-sub">Banned ' + escapeHtml(formatDateTime(ban.bannedAt)) + ' by ' + escapeHtml(ban.bannedBy || 'Sheet') + ' · ' + escapeHtml(ban.expiresAt ? 'until ' + formatDateTime(ban.expiresAt) : 'permanent') + ' · ban is ' + escapeHtml(ban.status) + '</div>' + (lbTargetCell(ban) ? '<div class="lb-appeal-targets">' + lbTargetCell(ban) + '</div>' : '')
      : '<div class="lb-sub">This ban is no longer in the sheet.</div>';
    const decided = a.status !== 'pending'
      ? '<div class="app-card-details"><span>Decided: <strong>' + escapeHtml(formatRelative(a.decidedAt)) + '</strong></span>' + (a.decidedBy ? '<span>By: <strong>' + escapeHtml(a.decidedBy) + '</strong></span>' : '') + '</div>' +
        (a.decisionReason ? '<div><div class="app-card-q">Message to the player</div><div class="app-card-a">' + escapeHtml(a.decisionReason) + '</div></div>' : '')
      : '';
    const actions = a.status === 'pending'
      ? '<button type="button" class="btn-small danger lb-ban-btn" data-appeal-deny="' + escapeHtml(a.appealId) + '">' + LB_DENY_ICON + '<span>Deny</span></button><button type="button" class="btn-small success lb-ban-btn" data-appeal-unban="' + escapeHtml(a.appealId) + '">' + LB_UNBAN_ICON + '<span>Unban</span></button>'
      : '';
    return '<div class="app-card lb-card">' +
      '<div class="app-card-head"><div class="app-card-user">' + (a.discordId ? '<img class="app-card-avatar" src="' + avatarUrl(a.discordId, null) + '" alt=""/>' : '') + who + '</div>' +
      (a.discordId ? '<span class="app-card-meta">' + escapeHtml(a.discordId) + '</span>' : '') + lbBanIdChip(a.banId) +
      '<span class="pill ' + (LB_APPEAL_PILL[a.status] || 'pending') + '">' + escapeHtml(a.status) + '</span>' +
      '<div class="app-card-actions">' + actions + '</div></div>' +
      '<div class="app-card-details"><span>Submitted: <strong>' + escapeHtml(formatDateTime(a.submittedAt)) + '</strong> (' + escapeHtml(formatRelative(a.submittedAt)) + ')</span><span class="mono">' + escapeHtml(a.appealId) + '</span></div>' +
      banLine +
      '<div class="app-card-qa"><div><div class="app-card-q">Appeal</div><div class="app-card-a lb-appeal-text">' + escapeHtml(a.reason) + '</div></div>' + decided + '</div>' +
    '</div>';
  }
  function loadLauncherAppeals() {
    return callAdmin('launcherAppeals.list', {}).then(function (d) {
      const meta = document.getElementById('lbAppealsMeta');
      const pendingBox = document.getElementById('lbAppealsPending');
      const historyWrap = document.getElementById('lbAppealsHistoryWrap');
      const historyBox = document.getElementById('lbAppealsHistory');
      if (!d || !d.ok) {
        meta.textContent = 'Could not load appeals: ' + ((d && d.error) || 'unknown error');
        return;
      }
      const pending = d.appeals.filter(function (a) { return a.status === 'pending'; });
      const decided = d.appeals.filter(function (a) { return a.status !== 'pending'; });
      setBadge('lbAppealsBadge', pending.length);
      setBadge('badgeLauncherAppeals', pending.length);
      meta.textContent = pending.length + ' pending appeal' + (pending.length === 1 ? '' : 's') + (d.stale ? ' · Google Sheets did not answer, showing the last saved list' : '');
      pendingBox.innerHTML = pending.map(renderLbAppealCard).join('') || '<div class="lb-empty">No appeals waiting for a decision.</div>';
      historyWrap.style.display = decided.length ? '' : 'none';
      document.getElementById('lbAppealsHistorySummary').textContent = 'Decided appeals (' + decided.length + ')';
      historyBox.innerHTML = decided.map(renderLbAppealCard).join('');
      [pendingBox, historyBox].forEach(wireLbCopy);
      pendingBox.querySelectorAll('[data-appeal-deny]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            openLbAppealModal(btn.getAttribute('data-appeal-deny'), 'deny');
        });
      });
      pendingBox.querySelectorAll('[data-appeal-unban]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            openLbAppealModal(btn.getAttribute('data-appeal-unban'), 'unban');
        });
      });
    });
  }
  const lbAppealModal = document.getElementById('lbAppealModal');
  const lbAppealOk = document.getElementById('lbAppealModalOk');
  let lbAppealTarget = null;
  function openLbAppealModal(appealId, decision) {
    lbAppealTarget = { appealId: appealId, decision: decision };
    const deny = decision === 'deny';
    document.getElementById('lbAppealModalTitle').textContent = deny ? 'Deny appeal' : 'Unban player';
    document.getElementById('lbAppealModalText').textContent = deny
      ? 'The ban stays. The player can appeal this ban again in 7 days.'
      : 'The ban is lifted right away and the appeal is marked as unbanned. The row stays in the sheet, marked inactive.';
    document.getElementById('lbAppealModalReason').value = '';
    document.getElementById('lbAppealModalError').style.display = 'none';
    lbAppealOk.classList.toggle('btn-danger', deny);
    lbAppealOk.classList.toggle('btn-primary', !deny);
    lbAppealOk.querySelector('.btn-label').textContent = deny ? 'Deny' : 'Unban';
    setBtnLoading(lbAppealOk, false);
    lbAppealModal.classList.add('active');
  }
  document.getElementById('lbAppealModalCancel').addEventListener('click', function () {
      lbAppealModal.classList.remove('active');
  });
  lbAppealModal.addEventListener('click', function (e) {
      if (e.target === lbAppealModal && !lbAppealOk.disabled) lbAppealModal.classList.remove('active');
  });
  lbAppealOk.addEventListener('click', function () {
    if (!lbAppealTarget) return;
    const target = lbAppealTarget;
    const errEl = document.getElementById('lbAppealModalError');
    setBtnLoading(lbAppealOk, true);
    callAdmin('launcherAppeals.decide', { appealId: target.appealId, decision: target.decision, reason: document.getElementById('lbAppealModalReason').value.trim() }).then(function (r) {
      setBtnLoading(lbAppealOk, false);
      if (r && r.ok) {
        lbAppealModal.classList.remove('active');
        showToast(target.decision === 'deny' ? 'Appeal denied.' : 'Player unbanned.', 'success');
        loadLauncherAppeals();
        loadLauncherBans();
        if (document.getElementById('lbSearchInput').value.trim()) runLbSearch();
      } else {
        errEl.textContent = LB_APPEAL_ERRORS[r && r.error] || ('Failed: ' + ((r && r.error) || 'unknown error'));
        errEl.style.display = '';
        if (r && r.error === 'not_pending') loadLauncherAppeals();
      }
    });
  });
  const lbBanModal = document.getElementById('lbBanModal');
  const lbDurationType = document.getElementById('lbBanDurationType');
  function openLbBanModal(prefill) {
    const p = prefill || {};
    document.getElementById('lbBanDiscord').value = p.discordId || '';
    document.getElementById('lbBanHwid').value = p.hwid || '';
    document.getElementById('lbBanIp').value = p.ip || '';
    document.getElementById('lbBanMc').value = p.mcUuid || '';
    document.getElementById('lbBanReason').value = '';
    lbDurationType.value = 'perm';
    document.getElementById('lbBanDays').disabled = true;
    document.getElementById('lbBanError').style.display = 'none';
    lbBanModal.classList.add('active');
  }
  lbDurationType.addEventListener('change', function () {
      document.getElementById('lbBanDays').disabled = lbDurationType.value !== 'days';
  });
  document.getElementById('lbBanCancelBtn').addEventListener('click', function () {
      lbBanModal.classList.remove('active');
  });
  lbBanModal.addEventListener('click', function (e) {
      if (e.target === lbBanModal) lbBanModal.classList.remove('active');
  });
  document.getElementById('lbManualBtn').addEventListener('click', function () {
      openLbBanModal({});
  });
  document.getElementById('lbSearchBtn').addEventListener('click', runLbSearch);
  let lbLiveTimer = null;
  document.getElementById('lbSearchInput').addEventListener('input', function () {
    clearTimeout(lbLiveTimer);
    const q = this.value.trim();
    if (q.length < 3) return;
    lbLiveTimer = setTimeout(runLbSearch, 400);
  });
  attachUserSuggest(document.getElementById('lbBanDiscord'), function () {});
  document.getElementById('lbSearchInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') runLbSearch();
  });
  document.getElementById('lbBanSubmitBtn').addEventListener('click', function () {
    const errEl = document.getElementById('lbBanError');
    const params = {
      discordId: document.getElementById('lbBanDiscord').value.trim(),
      hwid: document.getElementById('lbBanHwid').value.trim(),
      ip: document.getElementById('lbBanIp').value.trim(),
      mcUuid: document.getElementById('lbBanMc').value.trim(),
      reason: document.getElementById('lbBanReason').value.trim(),
      durationDays: lbDurationType.value === 'days' ? Number(document.getElementById('lbBanDays').value) : null
    };
    const fail = function (code) {
      errEl.textContent = LB_ERRORS[code] || ('Failed: ' + (code || 'unknown error'));
      errEl.style.display = '';
    };
    if (!params.discordId && !params.hwid && !params.ip && !params.mcUuid) return fail('missing_identifier');
    const btn = document.getElementById('lbBanSubmitBtn');
    setBtnLoading(btn, true);
    callAdmin('launcherBans.add', params).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast('Player banned.', 'success');
        lbBanModal.classList.remove('active');
        loadLauncherBans();
        if (document.getElementById('lbSearchInput').value.trim()) runLbSearch();
      } else fail(d && d.error);
    });
  });
  function staffAppTicketLine(t) {
    if (!t || t.state === 'none') return '<span class="app-ticket app-ticket--none">Ticket: <strong>not opened</strong></span>';
    const name = t.channelName ? '#' + escapeHtml(t.channelName) : 'ticket';
    if (t.state === 'open') return '<span class="app-ticket app-ticket--open">Ticket: <strong>open</strong> ' + (t.url ? '<a href="' + escapeHtml(t.url) + '" target="_blank" rel="noopener">' + name + ' ↗</a>' : name) + '</span>';
    return '<span class="app-ticket app-ticket--closed">Ticket: <strong>closed</strong> ' + name + '</span>';
  }
  const QA_OK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  const QA_BAD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>';
  function renderTestResult(text) {
    const lines = String(text).split('\n').map(function (l) {
        return l.trim();
    }).filter(Boolean);
    const head = lines.shift() || '';
    return '<div class="qa-test"><strong>' + escapeHtml(head) + '</strong><ul>' + lines.map(function (l) {
      const ok = l.indexOf('\u2705') === 0, bad = l.indexOf('\u274c') === 0;
      const body = l.replace(/^(\u2705|\u274c)\s*/, '');
      return '<li class="' + (ok ? 'is-ok' : bad ? 'is-bad' : '') + '">' + (ok ? QA_OK_ICON : bad ? QA_BAD_ICON : '') + '<span>' + escapeHtml(body) + '</span></li>';
    }).join('') + '</ul></div>';
  }
  function renderStaffAppCard(a, labels, roleLabel) {
    const facts = [], long = [];
    (labels || []).forEach(function (pair) {
      const key = pair[0], label = pair[1];
      const val = a.answers ? a.answers[key] : null;
      if (!val) return;
      if (key === 'testResult') {
          long.unshift('<div class="qa-item qa-wide"><div class="app-card-q">' + escapeHtml(label) + '</div>' + renderTestResult(val) + '</div>');
          return;
      }
      const html = '<div class="qa-item"><div class="app-card-q">' + escapeHtml(label) + '</div><div class="app-card-a">' + escapeHtml(val) + '</div></div>';
      if (String(val).length <= 40 && String(val).indexOf('\n') === -1) facts.push(html);
      else long.push(html);
    });
    const qa = (facts.length ? '<div class="qa-facts">' + facts.join('') + '</div>' : '') + long.join('');
    const extra = (a.extra ? '<div><div class="app-card-q">Anything else</div><div class="app-card-a">' + escapeHtml(a.extra) + '</div></div>' : '') +
      ((a.status === 'denied' || a.status === 'withdrawn' || a.status === 'banned') && a.denyReason ? '<div><div class="app-card-q">' + (a.status === 'withdrawn' ? 'Withdrawn' : a.status === 'banned' ? 'Ban reason' : 'Denial reason') + '</div><div class="app-card-a" style="color:var(--danger);">' + escapeHtml(a.denyReason) + '</div></div>' : '');
    return (
      '<div class="app-card staffapp-card" id="staffapp-' + a.discordId + '">' +
        '<div class="app-card-head">' +
          '<div class="app-card-user"><img class="app-card-avatar" src="' + avatarUrl(a.discordId, a.avatar) + '" alt=""/><div class="app-card-names"><strong>' + userLink(a.discordId, a.username || a.discordId) + '</strong><span class="app-card-meta">' + a.discordId + '</span></div></div>' +
          '<div class="app-card-tags"><span class="pill role-' + escapeHtml(a.role || 'staff') + '">' + escapeHtml(roleLabel || 'Staff Team') + '</span>' +
          '<span class="pill ' + a.status + '">' + a.status + '</span></div>' +
        '</div>' +
        '<div class="app-card-details"><span>Applied: <strong>' + formatRelative(a.appliedAt) + '</strong></span>' + (a.decidedAt ? '<span>Decided: <strong>' + formatRelative(a.decidedAt) + '</strong></span>' : '') + staffAppTicketLine(a.ticket) + '</div>' +
        '<div class="staffapp-body">' +
          '<div class="staffapp-side"><div class="staffapp-side-title">Player</div><div class="app-card-info" data-applicant="' + escapeHtml(a.discordId) + '"><span class="app-info-loading">Loading player info…</span></div></div>' +
          '<div class="staffapp-main"><div class="staffapp-side-title">Answers</div><div class="app-card-qa">' + qa + extra + '</div></div>' +
        '</div>' +
        '<div class="app-card-foot">' +
          (a.ticket && a.ticket.state === 'open' && a.ticket.url ? '<a class="btn-small" href="' + escapeHtml(a.ticket.url) + '" target="_blank" rel="noopener">Open ticket</a>' : '<button class="btn-small" data-action="ticket">Create ticket</button>') +
          (a.status === 'pending' ? '<span class="app-card-foot-spacer"></span><button class="btn-small danger" data-action="ban">Ban</button><button class="btn-small danger" data-action="deny">Deny</button><button class="btn-small success" data-action="accept">Accept</button>' : '') +
        '</div>' +
      '</div>'
    );
  }
  function fmtHours(ms) {
    const h = ms / 3600000;
    return h >= 10 ? Math.round(h) + ' h' : h >= 1 ? (Math.round(h * 10) / 10) + ' h' : Math.round(ms / 60000) + ' min';
  }
  function fmtAge(ms) {
    if (!ms) return '—';
    const days = Math.floor((Date.now() - ms) / 86400000);
    if (days < 60) return days + ' days';
    if (days < 730) return Math.floor(days / 30) + ' months';
    return (Math.round(days / 365 * 10) / 10) + ' years';
  }
  function loadApplicantInfo(a) {
    const box = document.querySelector('#staffapp-' + a.discordId + ' .app-card-info');
    if (!box) return;
    callAdmin('staffApplications.applicantInfo', { discordId: a.discordId }).then(function (d) {
      if (!d || !d.ok) {
        box.innerHTML = '<span class="app-info-loading">Player info unavailable.</span>';
        return;
      }
      const stat = function (label, value, cls) {
        return '<div class="app-info-stat' + (cls ? ' ' + cls : '') + '"><span>' + escapeHtml(label) + '</span><strong>' + escapeHtml(String(value)) + '</strong></div>';
      };
      const playtime = d.accounts.length ? fmtHours(d.playtimeMs) : 'No linked account';
      let html = '<div class="app-info-grid">' +
        stat('Played on Frost', playtime, d.playtimeMs >= 36000000 ? 'is-good' : '') +
        stat('Launcher user for', d.launcherFirstSeen ? fmtAge(d.launcherFirstSeen) : 'Never signed in', d.launcherFirstSeen ? '' : 'is-warn') +
        stat('On the server for', d.joinedAt ? fmtAge(d.joinedAt) : (d.inGuild ? '—' : 'Not a member'), d.inGuild ? '' : 'is-bad') +
        stat('Discord account age', fmtAge(d.accountCreatedAt), Date.now() - d.accountCreatedAt < 90 * 86400000 ? 'is-warn' : '') +
        stat('Active days (30d)', d.activeDays30) +
        stat('Messages this week', d.messagesThisWeek) +
        stat('Reputation', d.reps) +
        stat('Tickets opened', d.ticketsOpened) +
        stat('Timeouts', d.timeouts.length + (d.timedOutUntil ? ' (active)' : ''), d.timedOutUntil || d.timeouts.length >= 2 ? 'is-bad' : d.timeouts.length ? 'is-warn' : '') +
        '</div>';
      const tags = [];
      if (d.lite) tags.push('<span class="pill accepted">Lite</span>');
      if (d.booster) tags.push('<span class="pill">Booster</span>');
      if (d.launcherBanned) tags.push('<span class="pill denied">Launcher ban</span>');
      if (d.launcherDevices > 1) tags.push('<span class="pill pending">' + d.launcherDevices + ' PCs</span>');
      d.testAttempts.forEach(function (t, i) {
        tags.push('<span class="pill ' + (t.passed ? 'accepted' : 'denied') + '">Test ' + (i + 1) + ': ' + (t.expired ? 'expired' : t.percent + '%') + '</span>');
      });
      if (d.accounts.length) {
        tags.push('<span class="app-info-accounts">' + d.accounts.map(function (acc) {
          return escapeHtml(acc.name) + ' <span class="app-card-meta">' + fmtHours(acc.playtimeMs) + (acc.lastSeen ? ', last ' + formatRelative(acc.lastSeen) : '') + '</span>';
        }).join(' · ') + '</span>');
      }
      if (tags.length) html += '<div class="app-info-tags">' + tags.join('') + '</div>';
      if (d.timeouts.length) {
        html += '<details class="app-info-timeouts"><summary>Timeout history (' + d.timeouts.length + ')</summary><ul>' + d.timeouts.map(function (t) {
          const dur = t.durationMs ? fmtHours(t.durationMs) : '';
          return '<li><span class="mono">' + escapeHtml(new Date(t.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })) + '</span>' +
            (dur ? '<span class="app-card-meta">' + escapeHtml(dur) + '</span>' : '') +
            '<span class="app-info-reason">' + escapeHtml(t.reason || 'No reason recorded') + '</span>' +
            '<span class="app-card-meta">' + escapeHtml(t.auto ? 'Auto-mod' : (t.by ? 'by ' + t.by : '')) + '</span></li>';
        }).join('') + '</ul></details>';
      }
      box.innerHTML = html;
    });
  }
  function wireStaffAppActions(a) {
    const card = document.getElementById('staffapp-' + a.discordId);
    if (!card) return;
    card.querySelectorAll('button[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const decision = btn.dataset.action;
        if (decision === 'ticket') {
          setBtnLoading(btn, true);
          callAdmin('staffApplications.createTicket', { discordId: a.discordId }).then(function (d) {
            setBtnLoading(btn, false);
            if (d && d.ok) {
              showToast(d.existing ? 'A ticket is already open: #' + (d.channelName || '') : 'Ticket created: #' + (d.channelName || ''), 'success');
              loadStaffApps(currentStaffAppsFilter);
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
          return;
        }
        if (decision === 'ban') {
          askConfirm('Ban from staff applications?', (a.username || a.discordId) + " won't be able to apply again, and their staff page will show this reason instead of the recruitment form. A reason is required.", { reason: true, requireReason: true, okLabel: 'Ban' }, function (reason) {
            return callAdmin('staffApplications.ban', { discordId: a.discordId, reason: reason }).then(function (d) {
              if (d && d.ok) {
                  showToast('Banned from staff applications.', 'success');
                  loadStaffApps(currentStaffAppsFilter);
                  loadOverview();
              }
              else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
            });
          });
          return;
        }
        const opts = decision === 'deny' ? { reason: true, okLabel: 'Deny' } : { tone: 'primary', okLabel: 'Accept' };
        askConfirm(decision === 'accept' ? 'Accept application?' : 'Deny application?', (a.username || a.discordId) + "'s staff application." + (decision === 'deny' ? ' You can add a reason — the applicant will see it.' : ''), opts, function (reason) {
          return callAdmin('staffApplications.decide', { discordId: a.discordId, decision: decision, reason: reason || undefined }).then(function (d) {
            if (d && d.ok) {
                showToast('Application ' + decision + 'ed.', 'success');
                loadStaffApps(currentStaffAppsFilter);
                loadOverview();
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    });
  }
  let currentReportsFilter = '';
  document.querySelectorAll('#reportsFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#reportsFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentReportsFilter = btn.dataset.category;
      loadBugReports(currentReportsFilter);
    });
  });
  function loadBugReports(category) {
    return callAdmin('bugReports.list', { category: category }).then(function (d) {
      if (!d || !d.ok) return;
      const list = document.getElementById('reportsList');
      if (!d.reports.length) {
          list.innerHTML = '<p style="color:var(--muted);font-size:13px;">No reports here.</p>';
          return;
      }
      list.innerHTML = d.reports.map(renderReportCard).join('');
    });
  }
  function reportDownloadUrl(reportId, file) {
    return 'https://api.frostclient.eu/bug-reports/download?token=' + encodeURIComponent(loadToken())
      + '&reportId=' + encodeURIComponent(reportId) + '&file=' + encodeURIComponent(file);
  }
  function renderReportCard(r) {
    const details = (r.kind === 'cheat' ? [
      ['Type', r.cheatTypeLabel],
      ['Name given', r.cheatName],
      ['Notes', r.description],
      ['Mod id', (r.modIds || []).join(', ') || 'none found'],
      ['Mod name', r.modName],
      ['Top packages', (r.packages || []).join('\n')],
      ['SHA-256', r.sha256]
    ] : [
      ['Description', r.description],
      ['Mods', r.isModded ? (r.modList || 'Yes') : 'No (vanilla instance)'],
      ['Attached link', r.linkUrl]
    ]).filter(function (p) {
        return p[1];
    }).map(function (p) {
      return '<div><div class="app-card-q">' + escapeHtml(p[0]) + '</div><div class="app-card-a">' + escapeHtml(p[1]) + '</div></div>';
    }).join('');
    const files = [r.buglogFileName].concat(r.attachmentFileNames || []).filter(Boolean);
    const fileLinks = files.map(function (f) {
      return '<a class="btn-small" href="' + reportDownloadUrl(r.reportId, f) + '" target="_blank" rel="noopener">' + escapeHtml(f) + '</a>';
    }).join(' ');
    return (
      '<div class="app-card" id="report-' + escapeHtml(r.reportId) + '">' +
        '<div class="app-card-head">' +
          '<div class="app-card-user"><img class="app-card-avatar" src="' + avatarUrl(r.discordId, r.avatar) + '"/>' + userLink(r.discordId, r.username || r.discordId) + ' <span class="app-card-meta">' + r.discordId + '</span></div>' +
          '<span class="pill">' + escapeHtml(r.category || 'Unknown') + '</span>' +
        '</div>' +
        '<div class="app-card-details"><span>Reported: <strong>' + formatRelative(r.createdAt) + '</strong></span></div>' +
        '<div class="app-card-qa">' + details + '</div>' +
        '<div class="app-card-actions" style="margin-top:10px;">' + fileLinks + '</div>' +
      '</div>'
    );
  }

  let lastPartnerLogs = [];
  function loadPartnerLogs() {
    return callAdmin('partnerSignupLogs.list', {}).then(function (d) {
      if (!d || !d.ok) return;
      lastPartnerLogs = d.logs;
      renderPartnerLogsList();
    });
  }
  function renderPartnerLogsList() {
    const query = (document.getElementById('creatorsSearchInput').value || '').trim().toLowerCase();
    const filtered = !query ? lastPartnerLogs : lastPartnerLogs.filter(function (l) {
      return (l.username || '').toLowerCase().indexOf(query) !== -1 || String(l.discordId || '').indexOf(query) !== -1 || (l.code || '').toLowerCase().indexOf(query) !== -1;
    });
    const list = document.getElementById('partnerLogsList');
    if (!filtered.length) {
        list.innerHTML = '<p style="color:var(--muted);font-size:13px;">' + (lastPartnerLogs.length ? 'No matches.' : 'No signups logged yet.') + '</p>';
        return;
    }
    list.innerHTML = filtered.map(renderPartnerLogCard).join('');
    filtered.forEach(wirePartnerLogActions);
  }
  const creatorsSearchInput = document.getElementById('creatorsSearchInput');
  if (creatorsSearchInput) creatorsSearchInput.addEventListener('input', renderPartnerLogsList);
  function renderPartnerLogCard(l) {
    const logId = l.id || (l.discordId + '_' + l.loggedAt);
    const details = [
      ['Code', l.code],
      ['Previous code' + ((l.previousCodes || []).length > 1 ? 's' : ''), (l.previousCodes || []).length ? l.previousCodes.join(', ') : null],
      ['Promoting at', l.socialLink],
      ['Granted by', l.grantedBy ? ('Staff (' + l.grantedBy + ')') : null]
    ].filter(function (p) {
        return p[1];
    }).map(function (p) {
      return '<div><div class="app-card-q">' + escapeHtml(p[0]) + '</div><div class="app-card-a">' + escapeHtml(p[1]) + '</div></div>';
    }).join('');
    return (
      '<div class="app-card" id="creator-' + escapeHtml(logId) + '">' +
        '<div class="app-card-head">' +
          '<div class="app-card-user"><img class="app-card-avatar" src="' + avatarUrl(l.discordId, l.avatar) + '"/>' + userLink(l.discordId, l.username || l.discordId) + ' <span class="app-card-meta">' + l.discordId + '</span></div>' +
          (l.grantedBy ? '<span class="pill manual">staff grant</span>' : (l.hasSignupLog === false ? '<span class="pill manual">role only — no signup record</span>' : '')) +
          '<div class="app-card-actions">' +
            (l.code
              ? '<button class="btn-small" data-change-code-id="' + escapeHtml(l.discordId) + '" data-change-code-name="' + escapeHtml(l.username || l.discordId) + '">Change code</button>'
              : '<button class="btn-small success" data-add-code-id="' + escapeHtml(l.discordId) + '" data-add-code-name="' + escapeHtml(l.username || l.discordId) + '" data-add-code-tier="' + escapeHtml(l.tier || '') + '">Add code</button>') +
            '<button class="btn-small danger" data-delete-creator-id="' + escapeHtml(l.discordId) + '" data-delete-creator-name="' + escapeHtml(l.username || l.discordId) + '">Delete creator</button>' +
          '</div>' +
        '</div>' +
        '<div class="app-card-details"><span>Signed up: <strong>' + formatRelative(l.loggedAt) + '</strong></span></div>' +
        '<div class="app-card-qa">' + details + '</div>' +
      '</div>'
    );
  }
  function wirePartnerLogActions(l) {
    const logId = l.id || (l.discordId + '_' + l.loggedAt);
    const card = document.getElementById('creator-' + logId);
    if (!card) return;
    const changeBtn = card.querySelector('button[data-change-code-id]');
    if (changeBtn) changeBtn.addEventListener('click', function () {
        openChangeCodeModal(changeBtn.dataset.changeCodeId, changeBtn.dataset.changeCodeName);
    });
    const addBtn = card.querySelector('button[data-add-code-id]');
    if (addBtn) addBtn.addEventListener('click', function () {
        openChangeCodeModal(addBtn.dataset.addCodeId, addBtn.dataset.addCodeName, addBtn.dataset.addCodeTier || 'none');
    });
    const deleteBtn = card.querySelector('button[data-delete-creator-id]');
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function () {
        const targetId = deleteBtn.dataset.deleteCreatorId, name = deleteBtn.dataset.deleteCreatorName;
        askConfirm('Delete ' + name + ' as a creator?', 'Deletes their Whop discount code, removes their Media/Partner/Partner+ role, and removes them from the Partners sheet. This cannot be undone.', {}, function () {
          return callAdmin('staff.deleteCreator', { targetId: targetId }).then(function (d) {
            if (d && d.ok) {
                showToast('Creator deleted.', 'success');
                loadPartnerLogs();
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    }
  }
  const changeCodeModal = document.getElementById('changeCodeModal');
  const changeCodeInput = document.getElementById('changeCodeInput');
  const changeCodeStatus = document.getElementById('changeCodeStatus');
  let changeCodeTargetId = null;
  let changeCodeCheckTimer = null, changeCodeCheckSeq = 0;
  let changeCodeAddTier = null;
  const CREATOR_TIER_NAMES = { media: 'Media', partner: 'Partner', partner_plus: 'Partner+' };
  function setChangeCodeStatus(state, text) {
    changeCodeStatus.className = 'code-check-status' + (state ? ' ' + state : '');
    changeCodeStatus.textContent = text || '';
  }
  function openChangeCodeModal(userId, name, addTier) {
    changeCodeTargetId = userId;
    changeCodeAddTier = addTier || null;
    document.getElementById('changeCodeModalName').textContent = name;
    document.getElementById('changeCodeModalTitle').textContent = addTier ? 'Add code' : 'Change code';
    document.getElementById('changeCodeSubmitLabel').textContent = addTier ? 'Add code' : 'Change code';
    document.getElementById('changeCodeModalText').textContent = !addTier
      ? 'Deletes their old Whop code and creates a new one under the same discount terms. Takes effect immediately.'
      : CREATOR_TIER_NAMES[addTier]
        ? 'They have the ' + CREATOR_TIER_NAMES[addTier] + ' role, so the code gets the ' + CREATOR_TIER_NAMES[addTier] + ' commission and customer discount. Creates the Whop code and their Partners row right away.'
        : 'They no longer have a creator role, so a code cannot be added.';
    changeCodeInput.value = '';
    setChangeCodeStatus(null, '');
    document.getElementById('changeCodeError').style.display = 'none';
    changeCodeModal.classList.add('active');
  }
  changeCodeInput.addEventListener('input', function () {
    const raw = changeCodeInput.value.trim();
    clearTimeout(changeCodeCheckTimer);
    const mySeq = ++changeCodeCheckSeq;
    if (!raw) {
        setChangeCodeStatus(null, '');
        return;
    }
    if (raw.length < 3) {
        setChangeCodeStatus('taken', 'At least 3 characters.');
        return;
    }
    setChangeCodeStatus('checking', 'Checking…');
    changeCodeCheckTimer = setTimeout(function () {
      callAdmin('staff.codeCheck', { code: raw, excludeDiscordId: changeCodeTargetId || '' }).then(function (d) {
        if (mySeq !== changeCodeCheckSeq) return;
        if (d && d.ok && d.available) {
          setChangeCodeStatus('available', 'Available');
        } else {
          const reason = d && d.reason;
          setChangeCodeStatus('taken', reason === 'blocked' ? 'Not allowed — pick a different code.' : reason === 'invalid' ? 'Letters and numbers only.' : 'Already in use');
        }
      }).catch(function () {
        if (mySeq !== changeCodeCheckSeq) return;
        setChangeCodeStatus(null, '');
      });
    }, 450);
  });
  document.getElementById('changeCodeCancelBtn').addEventListener('click', function () {
      changeCodeModal.classList.remove('active');
  });
  changeCodeModal.addEventListener('click', function (e) {
      if (e.target === changeCodeModal) changeCodeModal.classList.remove('active');
  });
  document.getElementById('changeCodeSubmitBtn').addEventListener('click', function () {
    const code = changeCodeInput.value.trim();
    const errEl = document.getElementById('changeCodeError');
    errEl.style.display = 'none';
    if (!code || code.length < 3) {
      errEl.textContent = 'Enter a code (at least 3 characters).';
      errEl.style.display = '';
      return;
    }
    if (!changeCodeTargetId) return;
    const btn = document.getElementById('changeCodeSubmitBtn');
    setBtnLoading(btn, true);
    const adding = !!changeCodeAddTier;
    callAdmin(adding ? 'staff.assignCreatorCode' : 'staff.changeMediaCode', adding ? { targetId: changeCodeTargetId, code: code } : { targetId: changeCodeTargetId, newCode: code }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast(adding ? 'Code ' + d.code + ' added · ' + (CREATOR_TIER_NAMES[d.tier] || d.tier) + ': ' + d.commissionPercentage + '% commission, ' + d.discountPercentage + '% discount.' : 'Code changed to ' + d.code + '.', 'success');
        changeCodeModal.classList.remove('active');
        loadPartnerLogs();
      } else {
        const reasons = { no_creator_role: 'They have no Media, Partner or Partner+ role.', already_has_code: 'They already have a code. Use Change code instead.', code_unavailable: 'That code is already taken.', code_blocked: 'That code is not allowed.', invalid_code: 'Use 3 to 8 letters or numbers.' };
        errEl.textContent = 'Failed: ' + (reasons[d && d.error] || (d && d.error) || 'unknown error');
        errEl.style.display = '';
      }
    });
  });

  let lastBannedWords = [];
  function loadBannedWords() {
    return callAdmin('bannedWords.list', {}).then(function (d) {
      if (!d || !d.ok) return;
      lastBannedWords = d.words || [];
      renderBannedWordsList();
    });
  }
  function renderBannedWordsList() {
    const list = document.getElementById('bannedWordsList');
    if (!lastBannedWords.length) {
        list.innerHTML = '<p style="color:var(--muted);font-size:13px;">No blocked words yet.</p>';
        return;
    }
    list.innerHTML = lastBannedWords.map(function (w) {
      return '<span class="banned-word-chip">' +
        '<span class="banned-word-text" data-edit-word="' + escapeHtml(w) + '" title="Click to rename">' + escapeHtml(w) + '</span>' +
        '<button type="button" class="danger" data-delete-word="' + escapeHtml(w) + '" aria-label="Delete" title="Delete">✕</button>' +
      '</span>';
    }).join('');
    list.querySelectorAll('button[data-delete-word]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const word = btn.dataset.deleteWord;
        const previous = lastBannedWords;
        lastBannedWords = lastBannedWords.filter(function (w) {
            return w !== word;
        });
        renderBannedWordsList();
        callAdmin('bannedWords.delete', { word: word }).then(function (d) {
          if (!d || !d.ok) {
            showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
            lastBannedWords = previous;
            renderBannedWordsList();
          }
        });
      });
    });
    list.querySelectorAll('.banned-word-text[data-edit-word]').forEach(function (el) {
      el.addEventListener('click', function () {
        const oldWord = el.dataset.editWord;
        const newWord = window.prompt('Rename "' + oldWord + '" to:', oldWord);
        if (!newWord || !newWord.trim() || newWord.trim().toLowerCase() === oldWord.toLowerCase()) return;
        const trimmed = newWord.trim();
        const previous = lastBannedWords;
        lastBannedWords = lastBannedWords.map(function (w) {
            return w === oldWord ? trimmed : w;
        });
        renderBannedWordsList();
        callAdmin('bannedWords.update', { oldWord: oldWord, newWord: trimmed }).then(function (d) {
          if (!d || !d.ok) {
            showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
            lastBannedWords = previous;
            renderBannedWordsList();
          }
        });
      });
    });
  }
  const bannedWordAddBtn = document.getElementById('bannedWordAddBtn');
  if (bannedWordAddBtn) {
    bannedWordAddBtn.addEventListener('click', function () {
      const input = document.getElementById('bannedWordInput');
      const word = input.value.trim();
      if (!word) return;
      if (lastBannedWords.some(function (w) {
          return w.toLowerCase() === word.toLowerCase();
      })) {
        showToast('That word is already blocked.', 'error');
        return;
      }
      const previous = lastBannedWords;
      lastBannedWords = lastBannedWords.concat([word]);
      input.value = '';
      renderBannedWordsList();
      callAdmin('bannedWords.add', { word: word }).then(function (d) {
        if (!d || !d.ok) {
          showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          lastBannedWords = previous;
          renderBannedWordsList();
          loadBannedWords();
        }
      });
    });
    document.getElementById('bannedWordInput').addEventListener('keydown', function (e) {
        if (e.key === 'Enter') bannedWordAddBtn.click();
    });
  }
  let currentPartnerRankupFilter = 'pending';
  document.querySelectorAll('#partnerRankupFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#partnerRankupFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentPartnerRankupFilter = btn.dataset.status;
      loadPartnerRankupRequests(currentPartnerRankupFilter);
    });
  });
  const TIER_LABELS = { media: 'Media', partner: 'Partner', partner_plus: 'Partner+' };
  function loadPartnerRankupRequests(status) {
    return callAdmin('partnerRankupRequests.list', { status: status }).then(function (d) {
      if (!d || !d.ok) return;
      const list = document.getElementById('partnerRankupList');
      if (!d.requests.length) {
          list.innerHTML = '<p style="color:var(--muted);font-size:13px;">No rankup requests here.</p>';
          return;
      }
      list.innerHTML = d.requests.map(renderRankupRequestCard).join('');
      d.requests.forEach(wireRankupRequestActions);
    });
  }
  function renderRankupRequestCard(r) {
    const details = [
      ['Current tier', TIER_LABELS[r.currentTier] || r.currentTier],
      ['Requesting', TIER_LABELS[r.requestedTier] || r.requestedTier],
      ['Total orders', r.totalOrders], ['Followers', r.followers], ['Profile link', r.profileLink]
    ].filter(function (p) {
        return p[1] || p[1] === 0;
    }).map(function (p) {
      return '<div><div class="app-card-q">' + escapeHtml(String(p[0])) + '</div><div class="app-card-a">' + escapeHtml(String(p[1])) + '</div></div>';
    }).join('');
    return (
      '<div class="app-card" id="partnerrankup-' + r.discordId + '">' +
        '<div class="app-card-head">' +
          '<div class="app-card-user">' + userLink(r.discordId, r.username || r.discordId) + ' <span class="app-card-meta">' + r.discordId + '</span></div>' +
          '<span class="pill ' + r.status + '">' + r.status + '</span>' +
          (r.status === 'pending' ? '<div class="app-card-actions"><button class="btn-small success" data-action="accept">Accept</button><button class="btn-small danger" data-action="deny">Deny</button></div>' : '') +
          (r.sheetSyncPending ? '<div class="app-card-actions"><button class="btn-small warn" data-mark-synced-id="' + r.discordId + '">Sheet not updated — mark done</button></div>' : '') +
        '</div>' +
        '<div class="app-card-details"><span>Requested: <strong>' + formatRelative(r.requestedAt) + '</strong></span>' + (r.decidedAt ? '<span>Decided: <strong>' + formatRelative(r.decidedAt) + '</strong></span>' : '') + '</div>' +
        '<div class="app-card-qa">' + details + '</div>' +
      '</div>'
    );
  }
  function wireRankupRequestActions(r) {
    const card = document.getElementById('partnerrankup-' + r.discordId);
    if (!card) return;
    card.querySelectorAll('button[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const decision = btn.dataset.action;
        const note = decision === 'accept' ? ' Their Discord role will be swapped immediately.' : '';
        askConfirm(decision === 'accept' ? 'Accept rankup request?' : 'Deny rankup request?', (r.username || r.discordId) + "'s request to rank up to " + (TIER_LABELS[r.requestedTier] || r.requestedTier) + '.' + note, {}, function () {
          return callAdmin('partnerRankupRequests.decide', { discordId: r.discordId, decision: decision }).then(function (d) {
            if (d && d.ok) {
                showToast('Rankup request ' + decision + 'ed.', 'success');
                loadPartnerRankupRequests(currentPartnerRankupFilter);
                loadOverview();
            }
            else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    });
    const markSyncedBtn = card.querySelector('button[data-mark-synced-id]');
    if (markSyncedBtn) {
      markSyncedBtn.addEventListener('click', function () {
        callAdmin('partnerRankupRequests.markSheetSynced', { discordId: r.discordId }).then(function (d) {
          if (d && d.ok) {
              showToast('Marked as updated.', 'success');
              loadPartnerRankupRequests(currentPartnerRankupFilter);
          }
          else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
        });
      });
    }
  }
  const PE_ERRORS = {
    invalid_to: 'Enter a valid recipient email address.',
    invalid_subject: 'Add a subject (up to 200 characters).',
    invalid_body: 'Write the email before sending it.',
    rate_limited: 'Too many emails in a short time. Try again later.',
    smtp_not_configured: "The partners@ mailbox isn't connected on the server yet.",
    send_failed: 'The mail server refused the email.',
    already_decided: 'Someone already reviewed this email.',
    already_sending: 'This email is being sent right now.',
    not_found: 'This email no longer exists.'
  };
  const PE_STATUS = { pending: ['pending', 'Pending'], sent: ['sent', 'Sent'], denied: ['denied', 'Denied'] };
  let peState = null;
  let peReviewFilter = 'pending';
  function peError(d) {
    return (d && (PE_ERRORS[d.error] || d.detail || d.error)) || 'unknown error';
  }
  function loadPartnerEmails() {
    return callAdmin('partnerEmails.state').then(function (d) {
      if (d && d.ok) applyPartnerEmails(d);
    });
  }
  function applyPartnerEmails(d) {
    if (!d || !d.access) return;
    peState = d;
    if (d.pending) setBadge('badgePartnerEmails', d.pending.length);
    renderPartnerEmails();
  }
  function peFrame(html) {
    const f = document.createElement('iframe');
    f.className = 'pe-preview';
    f.setAttribute('sandbox', 'allow-same-origin');
    f.setAttribute('referrerpolicy', 'no-referrer');
    f.title = 'Email preview';
    f.srcdoc = '<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="dark"><base target="_blank"><style>html,body{background:transparent}body{margin:0;padding:16px 18px;font:14px/1.6 -apple-system,BlinkMacSystemFont,\'SF Pro Text\',sans-serif;color:#e5e5ea;word-wrap:break-word}b,strong{color:#f5f5f7}blockquote{margin:8px 0;padding-left:12px;border-left:3px solid #4fc8f8;color:#a1a1a6}h1,h2,h3{margin:12px 0 6px;line-height:1.3;color:#f5f5f7}a{color:#4fc8f8}hr{border:0;border-top:1px solid rgba(255,255,255,0.12)}</style></head><body>' + (html || '') + '</body></html>';
    f.addEventListener('load', function () {
      try {
          f.style.height = Math.min(Math.max(f.contentDocument.documentElement.scrollHeight, 80), f.classList.contains('pe-mail-frame') ? 20000 : 560) + 'px';
      } catch (e) {}
    });
    return f;
  }
  function peCard(e, opts) {
    const st = PE_STATUS[e.status] || ['withdrawn', e.status];
    const alwaysOpen = opts.review && e.status === 'pending';
    const card = document.createElement('div');
    card.className = 'app-card pe-card';
    card.innerHTML =
      '<div class="app-card-head">' +
        '<div class="app-card-user pe-subject">' + escapeHtml(e.subject) + '</div>' +
        '<span class="pill ' + st[0] + '">' + (e.sending ? 'Sending' : st[1]) + '</span>' +
        '<div class="app-card-actions">' +
          (alwaysOpen ? '' : '<button type="button" class="btn-small" data-pe="view">View email</button>') +
          (!alwaysOpen && peState && peState.access.review && !e.sending ? '<button type="button" class="btn-small danger" data-pe="delete">Delete</button>' : '') +
          (alwaysOpen ? '<button type="button" class="btn-small danger" data-pe="deny"' + (e.sending ? ' disabled' : '') + '>Deny</button><button type="button" class="btn-small success" data-pe="send"' + (e.sending ? ' disabled' : '') + '>Send</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="app-card-details">' +
        '<span>To: <strong>' + escapeHtml(e.to) + '</strong></span>' +
        (opts.showAuthor ? '<span>By: <strong>' + escapeHtml(e.authorName || e.authorId) + '</strong></span>' : '') +
        '<span>Written: <strong>' + formatRelative(e.createdAt) + '</strong></span>' +
        (e.decidedAt ? '<span>' + (e.status === 'sent' ? 'Sent' : 'Denied') + ': <strong>' + formatRelative(e.decidedAt) + (e.decidedByName ? ' by ' + escapeHtml(e.decidedByName) : '') + '</strong></span>' : '') +
      '</div>' +
      (e.lastError ? '<p class="pe-error">Last attempt failed: ' + escapeHtml(e.lastError) + '</p>' : '');
    if (alwaysOpen) card.appendChild(peFrame(e.html));
    const deleteBtn = card.querySelector('[data-pe="delete"]');
    if (deleteBtn) deleteBtn.addEventListener('click', function () {
      askConfirm('Delete this email?', '"' + e.subject + '" to ' + e.to + ' will be removed from the list for everyone. This can\'t be undone.', { okLabel: 'Delete' }, function () {
        return callAdmin('partnerEmails.delete', { id: e.id }).then(function (d) {
          if (d && d.access) applyPartnerEmails(d);
          if (d && d.ok) showToast('Email deleted.', 'success');
          else showToast("Couldn't delete: " + peError(d), 'error');
        });
      });
    });
    const viewBtn = card.querySelector('[data-pe="view"]');
    if (viewBtn) viewBtn.addEventListener('click', function () {
        openPartnerEmail(e);
    });
    card.querySelectorAll('[data-pe="send"], [data-pe="deny"]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const decision = btn.dataset.pe;
        const title = decision === 'send' ? 'Send this email?' : 'Deny this email?';
        const text = decision === 'send'
          ? '"' + e.subject + '" goes out from partners@frostclient.eu to ' + e.to + '.'
          : '"' + e.subject + '" by ' + (e.authorName || e.authorId) + ' won\'t be sent. They will see it as denied.';
        askConfirm(title, text, { tone: decision === 'send' ? 'primary' : 'danger', okLabel: decision === 'send' ? 'Send email' : 'Deny' }, function () {
          return callAdmin('partnerEmails.decide', { id: e.id, decision: decision }).then(function (d) {
            if (d && d.access) applyPartnerEmails(d);
            if (d && d.ok) showToast(decision === 'send' ? 'Email sent to ' + e.to + '.' : 'Email denied.', 'success');
            else showToast((decision === 'send' ? "Couldn't send: " : "Couldn't deny: ") + peError(d), 'error');
          });
        });
      });
    });
    return card;
  }
  const peEmailModal = document.getElementById('peEmailModal');
  function peFullDate(ms) {
    return ms ? new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  }
  function openPartnerEmail(e) {
    const st = PE_STATUS[e.status] || ['withdrawn', e.status];
    document.getElementById('peMailSubject').textContent = e.subject;
    const pill = document.getElementById('peMailStatus');
    pill.className = 'pill ' + st[0];
    pill.textContent = e.sending ? 'Sending' : st[1];
    document.getElementById('peMailTo').textContent = e.to;
    document.getElementById('peMailDate').textContent = peFullDate(e.status === 'sent' ? e.decidedAt : e.createdAt);
    const info = ['Written by ' + (e.authorName || e.authorId) + ' · ' + peFullDate(e.createdAt)];
    if (e.status === 'sent') info.push('Approved and sent' + (e.decidedByName ? ' by ' + e.decidedByName : ''));
    else if (e.status === 'denied') info.push('Denied' + (e.decidedByName ? ' by ' + e.decidedByName : '') + ' · ' + peFullDate(e.decidedAt));
    else info.push('Waiting for management review');
    document.getElementById('peMailInfo').textContent = info.join('  ·  ');
    const body = document.getElementById('peMailBody');
    body.textContent = '';
    const f = peFrame(e.html);
    f.classList.add('pe-mail-frame');
    body.appendChild(f);
    peEmailModal.classList.add('active');
    document.getElementById('peMailCloseBtn').focus();
  }
  function closePartnerEmail() {
    peEmailModal.classList.remove('active');
  }
  document.getElementById('peMailCloseBtn').addEventListener('click', closePartnerEmail);
  peEmailModal.addEventListener('click', function (ev) {
      if (ev.target === peEmailModal) closePartnerEmail();
  });
  document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && peEmailModal.classList.contains('active')) closePartnerEmail();
  });
  function peFill(id, items, empty, opts) {
    const list = document.getElementById(id);
    list.textContent = '';
    if (!items || !items.length) {
      list.innerHTML = '<p style="color:var(--muted);font-size:13px;">' + escapeHtml(empty) + '</p>';
      return;
    }
    items.forEach(function (e) {
        list.appendChild(peCard(e, opts));
    });
  }
  function renderPartnerEmails() {
    if (!peState) return;
    peFill('peSentList', peState.mine, "You haven't sent any partner emails yet.", {});
    if (peState.access.review) {
      if (peReviewFilter === 'pending') peFill('peReviewList', peState.pending, 'Nothing is waiting for review.', { review: true, showAuthor: true });
      else peFill('peReviewList', peState.history, 'No reviewed emails yet.', { showAuthor: true });
    }
  }
  document.querySelectorAll('#peReviewFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#peReviewFilter .filter-pill').forEach(function (b) {
          b.classList.toggle('active', b === btn);
      });
      peReviewFilter = btn.dataset.status;
      renderPartnerEmails();
    });
  });
  const peEditor = document.getElementById('peEditor');
  function peSyncPlaceholder() {
    peEditor.classList.toggle('empty', !peEditor.textContent.trim() && !peEditor.querySelector('li,hr'));
  }
  function peUpdateToolbar() {
    document.querySelectorAll('.pe-tool').forEach(function (b) {
      let on = false;
      try {
        if (b.dataset.cmd === 'formatBlock') on = String(document.queryCommandValue('formatBlock')).toLowerCase() === b.dataset.value;
        else if (['bold', 'italic', 'underline', 'strikeThrough', 'insertUnorderedList', 'insertOrderedList'].indexOf(b.dataset.cmd) !== -1) on = document.queryCommandState(b.dataset.cmd);
      } catch (e) {}
      b.classList.toggle('active', on);
    });
  }
  document.querySelectorAll('.pe-tool').forEach(function (b) {
    b.addEventListener('mousedown', function (e) {
        e.preventDefault();
    });
    b.addEventListener('click', function () {
      peEditor.focus();
      const cmd = b.dataset.cmd;
      if (cmd === 'createLink') {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return showToast('Select the text you want to turn into a link first.', 'error');
        const range = sel.getRangeAt(0).cloneRange();
        const url = (window.prompt('Link address', 'https://') || '').trim();
        if (!url || url === 'https://') return;
        if (!/^(https?:\/\/|mailto:)/i.test(url)) return showToast('Links have to start with https://, http:// or mailto:.', 'error');
        sel.removeAllRanges();
        sel.addRange(range);
        document.execCommand('createLink', false, url);
      } else if (cmd === 'formatBlock') {
        const current = String(document.queryCommandValue('formatBlock')).toLowerCase();
        document.execCommand('formatBlock', false, current === b.dataset.value ? 'div' : b.dataset.value);
      } else if (cmd === 'removeFormat') {
        document.execCommand('removeFormat');
        document.execCommand('unlink');
        document.execCommand('formatBlock', false, 'div');
      } else {
        document.execCommand(cmd);
      }
      peUpdateToolbar();
      peSyncPlaceholder();
    });
  });
  peEditor.addEventListener('focus', function () {
    try {
        document.execCommand('defaultParagraphSeparator', false, 'div');
    } catch (e) {}
  });
  peEditor.addEventListener('input', peSyncPlaceholder);
  peEditor.addEventListener('keyup', peUpdateToolbar);
  peEditor.addEventListener('mouseup', peUpdateToolbar);
  peEditor.addEventListener('paste', function (e) {
    const text = e.clipboardData && e.clipboardData.getData('text/plain');
    if (text == null) return;
    e.preventDefault();
    document.execCommand('insertText', false, text);
  });
  peEditor.addEventListener('drop', function (e) {
      e.preventDefault();
  });
  document.getElementById('peSendBtn').addEventListener('click', function () {
    const btn = this;
    const to = document.getElementById('peTo').value.trim();
    const subject = document.getElementById('peSubject').value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return showToast(PE_ERRORS.invalid_to, 'error');
    if (!subject) return showToast(PE_ERRORS.invalid_subject, 'error');
    if (!peEditor.textContent.trim()) return showToast(PE_ERRORS.invalid_body, 'error');
    setBtnLoading(btn, true);
    callAdmin('partnerEmails.submit', { to: to, subject: subject, html: peEditor.innerHTML }).then(function (d) {
      setBtnLoading(btn, false);
      if (!d || !d.ok) return showToast("Couldn't send: " + peError(d), 'error');
      applyPartnerEmails(d);
      document.getElementById('peTo').value = '';
      document.getElementById('peSubject').value = '';
      peEditor.innerHTML = '';
      peSyncPlaceholder();
      showToast('Email sent.', 'success');
    }).catch(function () {
      setBtnLoading(btn, false);
      showToast('Network error. Please try again.', 'error');
    });
  });
  let currentScamsFilter = '';
  document.querySelectorAll('#scamsFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#scamsFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentScamsFilter = btn.dataset.type;
      loadScams(currentScamsFilter);
    });
  });
  let loadedScamEntries = [];
  function loadScams(type) {
    return callAdmin('scams.list', { type: type, limit: 200 }).then(function (d) {
      if (!d || !d.ok) return;
      loadedScamEntries = d.entries;
      const rows = d.entries.map(function (e, i) {
        const target = e.targetUserId
          ? '<span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(e.targetUserId, e.targetAvatar) + '"/>' + userLink(e.targetUserId, e.targetUsername || e.targetUserId) + '</span>'
          : '—';
        const content = e.messageContent ? escapeHtml(e.messageContent).slice(0, 80) : '<span style="color:var(--muted-dim);">(no text)</span>';
        const actionerId = e.actorId || e.reporterId;
        const actionedBy = actionerId
          ? '<span class="cell-user"><img class="cell-avatar" src="' + avatarUrl(actionerId, e.actorAvatar) + '"/>' + userLink(actionerId, e.actorUsername || e.reporterUsername || actionerId) + '</span>'
          : '<span style="color:var(--muted-dim);">—</span>';
        const attachCount = (e.attachments || e.attachmentNames || []).length;
        const reviewBtns = e.type === 'attachment_only'
          ? '<button class="btn-small danger" data-scam-review="wrong" data-id="' + escapeHtml(e.id) + '"' + (e.review && e.review.label === 'wrong' ? ' disabled' : '') + '>Wrong Deletion</button> ' +
            '<button class="btn-small success" data-scam-review="ok" data-id="' + escapeHtml(e.id) + '"' + (e.review && e.review.label === 'ok' ? ' disabled' : '') + '>Correct</button> '
          : '';
        const deleteBtn = canPublishContent ? '<button class="btn-small danger" data-scam-delete-id="' + escapeHtml(e.id) + '">Delete</button>' : '';
        return '<tr class="clickable-row" data-scam-index="' + i + '"><td class="mono" style="white-space:nowrap;">' + formatRelative(e.timestamp) + '</td><td><span class="pill ' + e.type + '">' + e.type + '</span></td><td>' + target + '</td><td>' + content + '</td><td>' + actionedBy + '</td><td class="mono">' + (attachCount || '—') + '</td><td style="white-space:nowrap;">' + reviewBtns + deleteBtn + '</td></tr>';
      }).join('') || emptyRow(7, 'No scam entries logged yet.');
      const table = document.getElementById('scamsTable');
      table.innerHTML =
        '<thead><tr><th>When</th><th>Type</th><th>Target</th><th>Content</th><th>Actioned by</th><th>Files</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
      table.querySelectorAll('tr[data-scam-index]').forEach(function (row) {
        row.addEventListener('click', function (e) {
          if (e.target.closest('.user-link') || e.target.closest('button')) return;
          openScamDetail(loadedScamEntries[Number(row.dataset.scamIndex)]);
        });
      });
      table.querySelectorAll('button[data-scam-delete-id]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const entryId = btn.dataset.scamDeleteId;
          askConfirm('Delete this scam report?', 'Permanently removes it from the database.', {}, function () {
            return callAdmin('scams.delete', { id: entryId }).then(function (r) {
              if (r && r.ok) {
                  showToast('Scam report deleted.', 'success');
                  loadScams(currentScamsFilter);
              }
              else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
            });
          });
        });
      });
      table.querySelectorAll('button[data-scam-review]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const label = btn.dataset.scamReview;
          const entryId = btn.dataset.id;
          const run = function () {
            return callAdmin('scamfilter.review', { id: entryId, label: label }).then(function (r) {
              if (r && r.ok) {
                  showToast(label === 'wrong' ? 'Marked as wrong deletion — the rule learned from it.' + (r.paused ? ' It paused itself.' : '') : 'Confirmed as scam.', 'success');
                  loadScams(currentScamsFilter);
              }
              else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
            });
          };
          if (label === 'wrong') askConfirm('Mark as wrong deletion?', 'The rule counts this toward its own pause threshold.', {}, run);
          else run();
        });
      });
    });
  }

  const scamDetailModal = document.getElementById('scamDetailModal');
  const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp)(\?|$)/i;
  function openScamDetail(entry) {
    document.getElementById('scamDetailTitle').textContent = (entry.type || 'scam') + ' — ' + (entry.targetUsername || entry.targetUserId || 'unknown user');
    const actionerId = entry.actorId || entry.reporterId;
    document.getElementById('scamDetailMeta').innerHTML =
      '<span class="pill ' + entry.type + '">' + escapeHtml(entry.type) + '</span>' +
      '<span class="cell-user">Target: <img class="cell-avatar" src="' + avatarUrl(entry.targetUserId, entry.targetAvatar) + '"/><strong>' + userLink(entry.targetUserId, entry.targetUsername || entry.targetUserId || '—') + '</strong></span>' +
      (actionerId ? '<span class="cell-user">' + (entry.reporterId ? 'Reported' : 'Actioned') + ' by: <img class="cell-avatar" src="' + avatarUrl(actionerId, entry.actorAvatar) + '"/><strong>' + userLink(actionerId, entry.actorUsername || entry.reporterUsername || actionerId) + '</strong></span>' : '') +
      '<span>' + formatDateTime(entry.timestamp) + '</span>' +
      (entry.messageLink ? '<span><a href="' + escapeHtml(entry.messageLink) + '" target="_blank" rel="noopener noreferrer" style="color:var(--accent);">Original link</a></span>' : '');

    const attachments = entry.attachments || (entry.attachmentNames || []).map(function (n) {
        return { name: n, url: null };
    });
    const attachmentsHtml = attachments.map(function (a) {
      if (a.url && (IMAGE_EXT_RE.test(a.url) || (a.contentType || '').indexOf('image/') === 0)) {
        return '<a href="' + escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer"><img src="' + escapeHtml(a.url) + '" class="scam-attachment-img" alt="' + escapeHtml(a.name) + '"/></a>';
      }
      return a.url
        ? '<a href="' + escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer" class="transcript-attachment"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>' + escapeHtml(a.name) + '</a>'
        : '<span class="transcript-attachment" style="color:var(--muted-dim);cursor:default;"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>' + escapeHtml(a.name) + ' (expired)</span>';
    }).join('');

    document.getElementById('scamDetailBody').innerHTML =
      '<div class="transcript-content" style="white-space:pre-wrap;">' + (entry.messageContent ? escapeHtml(entry.messageContent) : '<span style="color:var(--muted-dim);">(no text content)</span>') + '</div>' +
      (attachmentsHtml ? '<div class="scam-attachment-grid">' + attachmentsHtml + '</div>' : '') +
      (entry.actionTaken ? '<div class="app-card-details" style="margin-top:14px;"><span>Action taken: <strong>' + escapeHtml(entry.actionTaken) + '</strong></span></div>' : '');
    scamDetailModal.classList.add('active');
  }
  document.getElementById('scamDetailCloseBtn').addEventListener('click', function () {
      scamDetailModal.classList.remove('active');
  });
  scamDetailModal.addEventListener('click', function (e) {
      if (e.target === scamDetailModal) scamDetailModal.classList.remove('active');
  });
  function loadLogs() {
    return callAdmin('logs.list', { limit: 200 }).then(function (d) {
      if (!d || !d.ok) return;
      const rows = d.entries.map(function (e) {
        const detail = e.targetUsername || e.targetUserId || e.detail || '—';
        const executedBy = userLink(e.actorId, e.actorUsername || e.actorId || '—');
        const result = e.result === 'success' ? '<span class="pill accepted">ok</span>' : '<span class="pill denied">' + escapeHtml(e.result || 'failed') + '</span>';
        return '<tr><td class="mono" style="white-space:nowrap;">' + formatRelative(e.timestamp) + '</td><td class="mono">' + escapeHtml(e.type) + '</td><td>' + escapeHtml(detail) + '</td><td>' + executedBy + '</td><td>' + escapeHtml(e.reason || '') + '</td><td>' + result + '</td></tr>';
      }).join('') || emptyRow(6, 'No dashboard actions logged yet.');
      document.getElementById('logsTable').innerHTML =
        '<thead><tr><th>When</th><th>Action</th><th>Target</th><th>Executed by</th><th>Reason</th><th>Result</th></tr></thead><tbody>' + rows + '</tbody>';
    });
  }
  const REVIEWS_PAGE_SIZE = 10;
  let lastReviews = [];
  function loadReviews() {
    return callAdmin('reviews.list').then(function (d) {
      if (!d || !d.ok) return;
      lastReviews = d.reviews;
      renderReviews(filterReviews(lastReviews), REVIEWS_PAGE_SIZE);
    });
  }
  function filterReviews(reviews) {
    const query = (document.getElementById('reviewsSearchInput').value || '').trim().toLowerCase();
    if (!query) return reviews;
    return reviews.filter(function (r) {
        return (r.username || '').toLowerCase().indexOf(query) !== -1;
    });
  }
  const reviewsSearchInput = document.getElementById('reviewsSearchInput');
  if (reviewsSearchInput) reviewsSearchInput.addEventListener('input', function () {
      renderReviews(filterReviews(lastReviews), REVIEWS_PAGE_SIZE);
  });
  function renderReviews(reviews, limit) {
    const shown = limit ? reviews.slice(0, limit) : reviews;
    const rows = shown.map(function (r) {
      const removeBtn = canPublishContent
        ? '<button class="btn-small danger" data-remove="' + (r.discordId || '') + '" data-export-index="' + r.exportIndex + '" data-submitted-at="' + escapeHtml(r.submittedAt || '') + '">Remove</button>'
        : '';
      const hasFps = r.fpsBefore != null && r.fpsAfter != null && !isNaN(Number(r.fpsBefore)) && !isNaN(Number(r.fpsAfter));
      const fps = hasFps ? Math.round(Number(r.fpsBefore)) + ' → ' + Math.round(Number(r.fpsAfter)) : '—';
      return '<tr><td><span class="cell-user"><img class="cell-avatar" src="' + reviewAvatarUrl(r) + '"/>' + userLink(r.discordId, r.username) + '</span></td><td class="mono">' + escapeHtml(r.stars || '') + '</td><td class="mono">' + fps + '</td><td style="max-width:340px;">' + escapeHtml((r.comment || '').slice(0, 140)) + '</td><td>' + removeBtn + '</td></tr>';
    }).join('') || emptyRow(5, 'No reviews yet.');
    const table = document.getElementById('reviewsTable');
    table.innerHTML = '<thead><tr><th>Reviewer</th><th>Rating</th><th>FPS</th><th>Comment</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
    table.querySelectorAll('button[data-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const discordId = btn.dataset.remove;
        const body = discordId
          ? { discordId: discordId }
          : { exportIndex: Number(btn.dataset.exportIndex), submittedAt: btn.dataset.submittedAt || '' };
        const note = discordId
          ? 'This deletes the Discord message and the export entry.'
          : 'This review has no Discord account left, so only the entry shown on the website is deleted.';
        askConfirm('Remove review?', note, {}, function () {
          return callAdmin('reviews.remove', body).then(function (d2) {
            if (d2 && d2.ok) {
                showToast('Review removed.', 'success');
                loadReviews();
            }
            else showToast('Failed: ' + (d2 && d2.error || 'unknown error'), 'error');
          });
        });
      });
    });
    const footer = document.getElementById('reviewsFooter');
    if (limit && reviews.length > limit) {
      footer.innerHTML = '<button type="button" class="view-all-btn" id="reviewsViewAllBtn">View all ' + reviews.length + ' reviews</button>';
      document.getElementById('reviewsViewAllBtn').addEventListener('click', function () {
          renderReviews(reviews, null);
      });
    } else if (!limit && reviews.length > REVIEWS_PAGE_SIZE) {
      footer.innerHTML = '<button type="button" class="view-all-btn" id="reviewsCollapseBtn">Show fewer</button>';
      document.getElementById('reviewsCollapseBtn').addEventListener('click', function () {
          renderReviews(reviews, REVIEWS_PAGE_SIZE);
      });
    } else {
      footer.innerHTML = '';
    }
  }
  let dropCapeOptionsLoaded = false;
  function loadDropCapeOptions() {
    if (dropCapeOptionsLoaded) return;
    dropCapeOptionsLoaded = true;
    const select = document.getElementById('dropTarget');
    if (!select) return;
    fetch('https://cdn.frostclient.eu/launcher/capes/capes.json', { cache: 'no-store' })
      .then(function (r) {
          return r.json();
      })
      .then(function (list) {
        if (!Array.isArray(list)) return;
        list.filter(function (c) {
            return c.store && c.store.checkout;
        }).forEach(function (c) {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = c.name + ' cloak';
          select.appendChild(opt);
        });
      })
      .catch(function () {
          dropCapeOptionsLoaded = false;
      });
  }
  document.getElementById('dropSubmitBtn').addEventListener('click', function () {
    const btn = this;
    const name = document.getElementById('dropName').value.trim();
    const link = document.getElementById('dropLink').value.trim();
    const code = document.getElementById('dropCode').value.trim();
    const description = document.getElementById('dropDescription').value.trim();
    const redeemTarget = document.getElementById('dropTarget').value;
    if (!name || (!link && !code)) {
        showToast('Name and a link or code are required.', 'error');
        return;
    }
    setBtnLoading(btn, true);
    callAdmin('drops.publish', { name: name, link: link, code: code, description: description, redeemTarget: redeemTarget }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast('Drop published!', 'success');
        ['dropName', 'dropLink', 'dropCode', 'dropDescription'].forEach(function (id) {
            document.getElementById(id).value = '';
        });
        document.getElementById('dropTarget').value = '';
      } else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  const CAPE_GIFT_CAPES_BASE = 'https://cdn.frostclient.eu/launcher/capes/';
  const CAPE_GIFT_STATUS_PILL = { active: 'accepted', full: 'pending', expired: 'withdrawn', revoked: 'denied' };
  let cosmeticsState = null;
  function renderCosmetics() {
    const box = document.getElementById('cosmeticsResult');
    const d = cosmeticsState;
    if (!d) { box.innerHTML = ''; return; }
    const p = d.player;
    const label = p.globalName || p.username || p.discordId;
    let html = '<div class="cos-player">'
      + (p.avatar ? '<img class="cos-avatar" src="' + escapeHtml(p.avatar) + '" alt=""/>' : '<div class="cos-avatar"></div>')
      + '<div><div class="cos-name">' + escapeHtml(label) + (p.username && p.globalName ? ' <span class="cos-handle">@' + escapeHtml(p.username) + '</span>' : '') + '</div>'
      + '<div class="cos-meta">' + escapeHtml(p.discordId) + (p.accounts && p.accounts.length ? ' · ' + escapeHtml(p.accounts.join(', ')) : '') + (p.rank ? ' · ' + escapeHtml(p.rank) : '') + '</div></div></div>';
    [['frame', 'Frames'], ['background', 'Backgrounds'], ['badge', 'Badges']].forEach(function (pair) {
      const key = pair[0];
      if (!d.catalog[key]) return;
      html += '<h3 class="cos-group">' + pair[1] + '</h3><div class="table-wrap"><table class="data-table"><tbody>';
      (d.catalog[key] || []).forEach(function (c) {
        const owned = (d.owned[key] || []).indexOf(c.id) !== -1;
        const fromRole = ((d.auto && d.auto[key]) || []).indexOf(c.id) !== -1;
        const equipped = d.equipped[key] === c.id;
        html += '<tr><td>' + escapeHtml(c.name) + ' <span class="cos-id">' + escapeHtml(c.id) + '</span></td>'
          + '<td>' + (owned ? '<span class="pill accepted">Owned</span>' : (fromRole ? '' : '<span class="pill withdrawn">Not owned</span>')) + (fromRole ? ' <span class="pill auto">From role</span>' : '') + (equipped ? ' <span class="pill manual">Equipped</span>' : '') + '</td>'
          + '<td class="cos-actions"><button type="button" class="btn-small' + (owned ? ' danger' : '') + '" data-cos-kind="' + key + '" data-cos-id="' + escapeHtml(c.id) + '" data-cos-owned="' + (owned ? '0' : '1') + '">' + (owned ? 'Remove' : 'Give') + '</button></td></tr>';
      });
      html += '</tbody></table></div>';
    });
    box.innerHTML = html;
  }
  function searchCosmetics() {
    const q = document.getElementById('cosmeticsQuery').value.trim();
    const box = document.getElementById('cosmeticsResult');
    if (!q) return;
    box.innerHTML = '<p class="cos-empty">Looking up…</p>';
    callAdmin('cosmetics.lookup', { query: q }).then(function (d) {
      if (d && d.ok) {
        cosmeticsState = d;
        renderCosmetics();
      } else {
        cosmeticsState = null;
        box.innerHTML = '<p class="cos-empty">' + (d && d.error === 'not_found' ? 'No player found. Use a Discord ID or a linked Minecraft username.' : 'Could not load this player.') + '</p>';
      }
    }).catch(function () {
      box.innerHTML = '<p class="cos-empty">Could not load this player.</p>';
    });
  }
  document.getElementById('cosmeticsSearchBtn').addEventListener('click', searchCosmetics);
  document.getElementById('cosmeticsSyncBtn').addEventListener('click', function () {
    const btn = this;
    const note = document.getElementById('cosmeticsSyncNote');
    btn.disabled = true;
    note.textContent = 'Starting…';
    callAdmin('cosmetics.syncRoles', {}).then(function (d) {
      btn.disabled = false;
      if (d && d.ok) {
        note.textContent = 'Sync started · it runs in the background and takes a few minutes, the result lands in Action Logs';
      } else {
        note.textContent = d && d.error === 'busy' ? 'A sync is already running' : 'Sync failed';
      }
    }).catch(function () {
      btn.disabled = false;
      note.textContent = 'Sync failed';
    });
  });
  document.getElementById('cosmeticsQuery').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') searchCosmetics();
  });
  document.getElementById('cosmeticsResult').addEventListener('click', function (e) {
    const btn = e.target.closest('[data-cos-id]');
    if (!btn || !cosmeticsState) return;
    const give = btn.getAttribute('data-cos-owned') === '1';
    btn.disabled = true;
    callAdmin('cosmetics.set', { discordId: cosmeticsState.player.discordId, kind: btn.getAttribute('data-cos-kind'), id: btn.getAttribute('data-cos-id'), owned: give }).then(function (d) {
      if (d && d.ok) {
        cosmeticsState.owned = d.owned;
        cosmeticsState.auto = d.auto;
        cosmeticsState.equipped = d.equipped;
        renderCosmetics();
        showToast(give ? 'Style given.' : 'Style removed.', 'success');
      } else {
        btn.disabled = false;
        showToast(d && d.error === 'insufficient_permission' ? 'Only the owner can change this style.' : 'Could not save the change.', 'error');
      }
    }).catch(function () {
      btn.disabled = false;
      showToast('Could not save the change.', 'error');
    });
  });
  let capeGiftCatalog = null;
  function capeGiftDefaultExpiry() {
    const d = new Date(Date.now() + 7 * 86400000);
    d.setSeconds(0, 0);
    const pad = function (n) {
        return String(n).padStart(2, '0');
    };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function updateCapeGiftThumb() {
    const thumb = document.getElementById('capeGiftThumb');
    const id = document.getElementById('capeGiftCape').value;
    const cape = (capeGiftCatalog || []).find(function (c) {
        return c.id === id;
    });
    if (!cape) {
      thumb.hidden = true;
      return;
    }
    thumb.src = CAPE_GIFT_CAPES_BASE + encodeURIComponent(cape.file);
    thumb.hidden = false;
  }
  function renderCapeGiftGrid() {
    const grid = document.getElementById('capeGiftGrid');
    const q = document.getElementById('capeGiftSearch').value.trim().toLowerCase();
    const selected = document.getElementById('capeGiftCape').value;
    const list = (capeGiftCatalog || []).filter(function (c) {
        return !q || String(c.name || c.id).toLowerCase().indexOf(q) !== -1 || String(c.id).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) {
        return String(a.name || a.id).localeCompare(String(b.name || b.id));
    });
    if (!list.length) {
      grid.innerHTML = '<p class="cg-empty">' + (q ? 'No cloaks match “' + escapeHtml(q) + '”.' : 'No cloaks found.') + '</p>';
      return;
    }
    grid.innerHTML = list.map(function (c) {
      const tags = [c.animated ? 'Animated' : ''].filter(Boolean);
      return '<button type="button" class="cg-card' + (c.id === selected ? ' is-selected' : '') + '" data-id="' + escapeHtml(c.id) + '" aria-pressed="' + (c.id === selected) + '">' +
        '<span class="cg-thumb" style="background-image:url(\'' + escapeHtml(CAPE_GIFT_CAPES_BASE + encodeURIComponent(c.file)) + '\')"></span>' +
        '<span class="cg-name">' + escapeHtml(c.name || c.id) + '</span>' +
        (tags.length ? '<span class="cg-tags">' + escapeHtml(tags.join(' · ')) + '</span>' : '') +
        '</button>';
    }).join('');
    grid.querySelectorAll('.cg-card').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const select = document.getElementById('capeGiftCape');
        select.value = btn.dataset.id;
        select.dispatchEvent(new Event('change'));
        renderCapeGiftGrid();
      });
    });
  }
  function loadCapeGiftCatalog() {
    if (capeGiftCatalog) return Promise.resolve(capeGiftCatalog);
    const select = document.getElementById('capeGiftCape');
    return fetch(CAPE_GIFT_CAPES_BASE + 'capes.json', { cache: 'no-store' })
      .then(function (r) {
          return r.json();
      })
      .then(function (list) {
        capeGiftCatalog = Array.isArray(list) ? list.filter(function (c) {
            return c.id !== 'default';
        }) : [];
        select.innerHTML = '<option value=""></option>';
        capeGiftCatalog.slice().sort(function (a, b) {
            return String(a.name || a.id).localeCompare(String(b.name || b.id));
        }).forEach(function (c) {
          const opt = document.createElement('option');
          opt.value = c.id;
          opt.textContent = (c.name || c.id) + (c.tag === 'hidden' ? ' (hidden)' : '');
          select.appendChild(opt);
        });
        select.value = '';
        updateCapeGiftThumb();
        renderCapeGiftGrid();
        return capeGiftCatalog;
      })
      .catch(function () {
        document.getElementById('capeGiftGrid').innerHTML = '<p class="cg-empty">Could not load cloaks.</p>';
        select.innerHTML = '<option value="">Could not load cloaks</option>';
        capeGiftCatalog = null;
      });
  }
  function renderCapeGifts(gifts) {
    const table = document.getElementById('capeGiftTable');
    let html = '<thead><tr><th>Cloak</th><th>Claims</th><th>Available until</th><th>Status</th><th>Link</th><th></th></tr></thead><tbody>';
    if (!gifts.length) {
      html += emptyRow(6, 'No cloak gifts yet.');
    } else {
      gifts.forEach(function (g) {
        const claims = g.claims + ' / ' + (g.maxClaims == null ? '∞' : g.maxClaims);
        const canRevoke = g.status === 'active' || g.status === 'full';
        html += '<tr>'
          + '<td>' + escapeHtml(g.capeName) + '</td>'
          + '<td>' + escapeHtml(claims) + '</td>'
          + '<td>' + escapeHtml(formatDateTime(g.expiresAt)) + '</td>'
          + '<td><span class="pill ' + (CAPE_GIFT_STATUS_PILL[g.status] || '') + '">' + escapeHtml(g.status) + '</span></td>'
          + '<td><button type="button" class="btn-small" data-cape-gift-copy="' + escapeHtml(g.url) + '">Copy link</button></td>'
          + '<td>' + (canRevoke ? '<button type="button" class="btn-small danger" data-cape-gift-revoke="' + escapeHtml(g.code) + '">Disable</button>' : '') + '</td>'
          + '</tr>';
      });
    }
    table.innerHTML = html + '</tbody>';
  }
  function loadCapeGiftList() {
    return callAdmin('capeGift.list', {}).then(function (d) {
      if (d && d.ok) renderCapeGifts(d.gifts || []);
      else document.getElementById('capeGiftTable').innerHTML = '<tbody>' + emptyRow(6, 'Could not load cloak gifts.') + '</tbody>';
    });
  }
  function loadCapeGiftPage() {
    const expires = document.getElementById('capeGiftExpires');
    if (!expires.value) expires.value = capeGiftDefaultExpiry();
    return Promise.all([loadCapeGiftCatalog(), loadCapeGiftList()]);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        resolve();
      } catch (e) {
        reject(e);
      }
      ta.remove();
    });
  }
  document.getElementById('capeGiftCape').addEventListener('change', function () {
    updateCapeGiftThumb();
    const cape = (capeGiftCatalog || []).find(function (c) { return c.id === document.getElementById('capeGiftCape').value; });
    const label = document.getElementById('capeGiftSelected');
    label.textContent = cape ? 'Selected: ' + (cape.name || cape.id) : 'No cloak selected';
    label.classList.toggle('is-set', !!cape);
  });
  document.getElementById('capeGiftSearch').addEventListener('input', renderCapeGiftGrid);
  document.getElementById('capeGiftUnlimited').addEventListener('change', function () {
      document.getElementById('capeGiftMax').disabled = this.checked;
  });
  document.getElementById('capeGiftSubmitBtn').addEventListener('click', function () {
    const btn = this;
    const capeId = document.getElementById('capeGiftCape').value;
    const unlimited = document.getElementById('capeGiftUnlimited').checked;
    const maxClaims = Number(document.getElementById('capeGiftMax').value);
    const expiresRaw = document.getElementById('capeGiftExpires').value;
    const expires = expiresRaw ? new Date(expiresRaw) : null;
    if (!capeId) {
        showToast('Pick a cloak first.', 'error');
        return;
    }
    if (!unlimited && (!Number.isInteger(maxClaims) || maxClaims < 1)) {
        showToast('Max claims must be a whole number of at least 1.', 'error');
        return;
    }
    if (!expires || isNaN(expires.getTime()) || expires.getTime() <= Date.now()) {
        showToast('Pick an end date in the future.', 'error');
        return;
    }
    setBtnLoading(btn, true);
    callAdmin('capeGift.create', {
      capeId: capeId,
      unlimited: unlimited,
      maxClaims: unlimited ? null : maxClaims,
      expiresAt: expires.toISOString(),
      description: document.getElementById('capeGiftDescription').value.trim()
    }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        document.getElementById('capeGiftLink').value = d.gift.url;
        document.getElementById('capeGiftResult').hidden = false;
        copyText(d.gift.url).then(function () {
            showToast('Gift link created and copied.', 'success');
        }).catch(function () {
            showToast('Gift link created.', 'success');
        });
        loadCapeGiftList();
      } else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
    });
  });
  document.getElementById('capeGiftCopyBtn').addEventListener('click', function () {
    copyText(document.getElementById('capeGiftLink').value).then(function () {
        showToast('Link copied.', 'success');
    }).catch(function () {
        showToast('Could not copy the link.', 'error');
    });
  });
  document.getElementById('capeGiftTable').addEventListener('click', function (e) {
    const copyBtn = e.target.closest('[data-cape-gift-copy]');
    if (copyBtn) {
      copyText(copyBtn.getAttribute('data-cape-gift-copy')).then(function () {
          showToast('Link copied.', 'success');
      }).catch(function () {
          showToast('Could not copy the link.', 'error');
      });
      return;
    }
    const revokeBtn = e.target.closest('[data-cape-gift-revoke]');
    if (!revokeBtn) return;
    const code = revokeBtn.getAttribute('data-cape-gift-revoke');
    askConfirm('Disable gift link?', 'Nobody else will be able to claim it. Cloaks already claimed stay with their owners.', { okLabel: 'Disable' }, function () {
      return callAdmin('capeGift.revoke', { code: code }).then(function (d) {
        if (d && d.ok) {
          showToast('Gift disabled.', 'success');
          loadCapeGiftList();
        } else showToast('Failed: ' + (d && d.error || 'unknown error'), 'error');
      });
    });
  });
  document.getElementById('gwSubmitBtn').addEventListener('click', function () {
    const btn = this;
    const title = document.getElementById('gwTitle').value.trim();
    const description = document.getElementById('gwDescription').value.trim();
    const winners = document.getElementById('gwWinners').value.trim();
    const duration = document.getElementById('gwDuration').value.trim();
    const channelId = document.getElementById('gwChannelId').value.trim();
    if (!title || !channelId) {
        showToast('Title and channel ID are required.', 'error');
        return;
    }
    setBtnLoading(btn, true);
    callAdmin('giveaway.publish', { title: title, description: description, winners: winners, duration: duration, channelId: channelId }).then(function (d) {
      setBtnLoading(btn, false);
      if (d && d.ok) {
        showToast('Giveaway published!', 'success');
        ['gwTitle', 'gwDescription', 'gwWinners', 'gwDuration', 'gwChannelId'].forEach(function (id) {
            document.getElementById(id).value = '';
        });
      } else showToast('Failed: ' + (d && d.error === 'invalid_input' ? 'Check winners count and duration format.' : (d && d.error || 'unknown error')), 'error');
    });
  });
  let lastOpenTickets = [];
  let ticketsClaimSortDir = 'asc';
  function renderTicketsTable() {
    const sorted = lastOpenTickets.slice().sort(function (a, b) {
      if (!!a.isPriority !== !!b.isPriority) return b.isPriority - a.isPriority;
      const aClaimed = a.claimedBy ? 1 : 0, bClaimed = b.claimedBy ? 1 : 0;
      const diff = aClaimed - bClaimed;
      if (diff !== 0) return ticketsClaimSortDir === 'asc' ? diff : -diff;
      return (a.createdAt ? Date.parse(a.createdAt) : 0) - (b.createdAt ? Date.parse(b.createdAt) : 0);
    });
    const rows = sorted.map(function (t) {
      const name = (t.isPriority ? '<span class="priority-flag" title="Priority ticket"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg></span>' : '') + escapeHtml(t.name);
      const claimedCell = t.claimedBy ? userLink(t.claimedBy, t.claimedByUsername || t.claimedBy) : '<span class="pill pending">unclaimed</span>';
      return '<tr class="clickable-row ' + (t.isPriority ? 'priority-row' : '') + '" data-channel="' + t.id + '"><td>' + name + '</td><td class="mono">' + escapeHtml(t.category || '—') + '</td><td>' + claimedCell + '</td><td class="mono">' + formatRelative(t.createdAt ? Date.parse(t.createdAt) : null) + '</td><td>' + ticketActionButtons(t) + '</td></tr>';
    }).join('') || emptyRow(5, 'No open tickets.');
    const ticketsTable = document.getElementById('ticketsTable');
    ticketsTable.innerHTML =
      '<thead><tr><th>Channel</th><th>Category</th><th>Claimed by</th><th>Created</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
    ticketsTable.querySelectorAll('tr[data-channel]').forEach(function (row) {
      row.addEventListener('click', function (e) {
        if (e.target.closest('.user-link') || e.target.closest('button')) return;
        openLiveTicket(row.dataset.channel);
      });
    });
    bindTicketActionButtons(ticketsTable, function () {
        loadTickets();
    });
  }
  function ticketActionButtons(t) {
    const canUnclaim = t.claimedBy === myUserId || canReviewApplications;
    let html = '';
    if (!t.claimedBy) html += '<button class="btn-small" data-ticket-claim="' + t.id + '">Claim</button> ';
    else if (canUnclaim) html += '<button class="btn-small" data-ticket-unclaim="' + t.id + '">Unclaim</button> ';
    if (canReviewApplications) html += '<button class="btn-small danger" data-ticket-close="' + t.id + '" data-ticket-close-name="' + escapeHtml(t.name || t.id) + '">Close</button>';
    return html;
  }
  function bindTicketActionButtons(root, onDone) {
    root.querySelectorAll('button[data-ticket-claim]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        callAdmin('tickets.claim', { channelId: btn.dataset.ticketClaim }).then(function (d) {
          if (d && d.ok) {
              showToast('Claimed.', 'success');
              onDone();
          }
          else if (d && d.error === 'claim_limit_reached') {
            const names = (d.claimedChannelIds || []).map(function (id) {
              const t = lastOpenTickets.find(function (x) {
                  return x.id === id;
              });
              return t ? t.name : id;
            });
            showToast('Claim limit reached (' + d.limit + ').' + (names.length ? ' Finish first: ' + names.join(', ') : ''), 'error');
          }
          else showToast('Failed to claim: ' + (d && d.error || 'unknown error'), 'error');
        });
      });
    });
    root.querySelectorAll('button[data-ticket-unclaim]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        callAdmin('tickets.unclaim', { channelId: btn.dataset.ticketUnclaim }).then(function (d) {
          if (d && d.ok) {
              showToast('Unclaimed.', 'success');
              onDone();
          }
          else showToast('Failed to unclaim: ' + (d && d.error || 'unknown error'), 'error');
        });
      });
    });
    root.querySelectorAll('button[data-ticket-close]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const channelId = btn.dataset.ticketClose, name = btn.dataset.ticketCloseName;
        askConfirm('Close this ticket?', 'Closes "' + name + '" immediately, no confirmation from the ticket owner is asked.', { reason: true }, function (reason) {
          return callAdmin('tickets.close', { channelId: channelId, reason: reason || undefined }).then(function (d) {
            if (d && d.ok) {
                showToast('Ticket closed.', 'success');
                onDone();
            }
            else showToast('Failed to close: ' + (d && d.error || 'unknown error'), 'error');
          });
        });
      });
    });
  }
  const ticketsClaimSortToggle = document.getElementById('ticketsClaimSortToggle');
  if (ticketsClaimSortToggle) {
    ticketsClaimSortToggle.addEventListener('click', function () {
      ticketsClaimSortDir = ticketsClaimSortDir === 'asc' ? 'desc' : 'asc';
      ticketsClaimSortToggle.dataset.dir = ticketsClaimSortDir;
      ticketsClaimSortToggle.innerHTML = (ticketsClaimSortDir === 'asc' ? 'Unclaimed first' : 'Claimed first') + ' <span class="sort-arrow">↓</span>';
      renderTicketsTable();
    });
  }
  function loadTickets() {
    return callAdmin('tickets.overview').then(function (d) {
      if (!d || !d.ok) return;
      document.getElementById('ticketsStats').innerHTML =
        '<div class="stat-card"><div class="num">' + d.openCount + '</div><div class="label">Open tickets</div></div>' +
        '<div class="stat-card"><div class="num">' + d.closedCount + '</div><div class="label">Closed tickets</div></div>';
      lastOpenTickets = d.open || [];
      renderTicketsTable();
    });
  }
  let currentTicketArchiveFilter = '';
  document.querySelectorAll('#ticketArchiveFilter .filter-pill').forEach(function (btn) {
    btn.addEventListener('click', function () {
      document.querySelectorAll('#ticketArchiveFilter .filter-pill').forEach(function (b) {
          b.classList.remove('active');
      });
      btn.classList.add('active');
      currentTicketArchiveFilter = btn.dataset.status;
      loadTicketArchive(currentTicketArchiveFilter);
    });
  });
  const TICKET_ARCHIVE_STATUS_PILL = { open: 'pending', closed: 'accepted', deleted: 'denied' };
  let lastTicketArchiveEntries = [];
  function loadTicketArchive(status) {
    return callAdmin('ticketArchive.list', { status: status }).then(function (d) {
      if (!d || !d.ok) return;
      lastTicketArchiveEntries = d.entries;
      const archiveFilter = document.getElementById('ticketArchiveFilter');
      if (archiveFilter) archiveFilter.style.display = canPublishContent ? '' : 'none';
      const archiveTitle = document.querySelector('#view-ticketArchive .panel-head h2');
      if (archiveTitle) archiveTitle.textContent = canPublishContent ? 'Ticket archive' : 'My solved tickets';
      renderTicketArchiveTable();
    });
  }
  function renderTicketArchiveTable() {
    const query = (document.getElementById('ticketArchiveSearchInput').value || '').trim().toLowerCase();
    const entries = !query ? lastTicketArchiveEntries : lastTicketArchiveEntries.filter(function (t) {
      return (t.createdByUsername || '').toLowerCase().indexOf(query) !== -1 ||
        (t.channelName || '').toLowerCase().indexOf(query) !== -1 ||
        String(t.ticketNumber != null ? t.ticketNumber : '').indexOf(query) !== -1 ||
        String(t.createdBy || '').indexOf(query) !== -1;
    });
    const rows = entries.map(function (t) {
        const created = t.createdBy ? userLink(t.createdBy, t.createdByUsername || t.createdBy) : '—';
        const claimed = t.claimedBy ? userLink(t.claimedBy, t.claimedByUsername || t.claimedBy) : '—';
        const closed = t.closedBy ? userLink(t.closedBy, t.closedByUsername || t.closedBy) : '—';
        const name = (t.isPriority ? '<span class="priority-flag" title="Priority ticket"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg></span>' : '') + escapeHtml(t.channelName || t.channelId);
        const deleteBtn = canPublishContent ? ' <button class="btn-small danger" data-archive-delete="' + t.channelId + '">Delete</button>' : '';
        const recoverBtn = (canPublishContent && t.status !== 'open') ? ' <button class="btn-small" data-archive-recover="' + t.channelId + '">Recover</button>' : '';
        return '<tr class="clickable-row ' + (t.isPriority ? 'priority-row' : '') + '" data-channel="' + t.channelId + '">' +
          '<td>' + name + '</td>' +
          '<td class="mono">' + escapeHtml(t.category || '—') + '</td>' +
          '<td>' + created + '</td>' +
          '<td class="mono">' + formatRelative(t.createdAt) + '</td>' +
          '<td>' + claimed + '</td>' +
          '<td>' + closed + '</td>' +
          '<td><span class="pill ' + (TICKET_ARCHIVE_STATUS_PILL[t.status] || '') + '">' + escapeHtml(t.status) + '</span></td>' +
          '<td class="actions-cell"><button class="btn-small" data-transcript="' + t.channelId + '">View chat</button>' + recoverBtn + deleteBtn + '</td>' +
        '</tr>';
      }).join('') || emptyRow(8, lastTicketArchiveEntries.length ? 'No tickets match your search.' : (canPublishContent ? 'No archived tickets yet.' : 'You have no solved tickets yet.'));
      const table = document.getElementById('ticketArchiveTable');
      table.innerHTML =
        '<thead><tr><th>Ticket</th><th>Category</th><th>Created by</th><th>Created</th><th>Claimed by</th><th>Closed by</th><th>Status</th><th></th></tr></thead><tbody>' + rows + '</tbody>';
      table.querySelectorAll('button[data-transcript]').forEach(function (btn) {
        btn.addEventListener('click', function () {
            openTranscript(btn.dataset.transcript);
        });
      });
      table.querySelectorAll('button[data-archive-delete]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const channelId = btn.dataset.archiveDelete;
          askConfirm('Delete this archived ticket?', 'Permanently removes the transcript and record.', {}, function () {
            return callAdmin('ticketArchive.delete', { channelId: channelId }).then(function (r) {
              if (r && r.ok) {
                  showToast('Ticket deleted.', 'success');
                  loadTicketArchive(currentTicketArchiveFilter);
              }
              else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
            });
          });
        });
      });
      table.querySelectorAll('button[data-archive-recover]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          const channelId = btn.dataset.archiveRecover;
          askConfirm('Recover this ticket?', 'Creates a new ticket channel in the same category, re-adds the original owner and replays the archived messages via webhook.', { tone: 'primary', okLabel: 'Recover' }, function () {
            return callAdmin('ticketArchive.recover', { channelId: channelId }).then(function (r) {
              if (r && r.ok) {
                  showToast('Ticket recovered as #' + (r.channelName || 'ticket') + '.', 'success');
                  loadTicketArchive(currentTicketArchiveFilter);
              }
              else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
            });
          });
        });
      });
      table.querySelectorAll('tr[data-channel]').forEach(function (row) {
        row.addEventListener('click', function (e) {
          if (e.target.closest('.user-link') || e.target.closest('button')) return;
          openTranscript(row.dataset.channel);
        });
      });
  }
  const ticketArchiveSearchInput = document.getElementById('ticketArchiveSearchInput');
  if (ticketArchiveSearchInput) ticketArchiveSearchInput.addEventListener('input', renderTicketArchiveTable);

  function renderTranscriptMessagesHtml(messages) {
    return messages.map(function (m) {
      const attachments = (m.attachments || []).map(function (a) {
        return '<a href="' + escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer" class="transcript-attachment"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg>' + escapeHtml(a.name) + '</a>';
      }).join('');
      const embeds = (m.embeds || []).map(function (e) {
        return '<div class="transcript-embed">' + (e.title ? '<strong>' + escapeHtml(e.title) + '</strong><br/>' : '') + (e.description ? escapeHtml(e.description) : '') + '</div>';
      }).join('');
      return '<div class="transcript-msg">' +
        '<img class="transcript-avatar" src="' + escapeHtml(m.authorAvatar) + '"/>' +
        '<div class="transcript-body">' +
          '<div class="transcript-head"><span class="transcript-author">' + escapeHtml(m.authorTag) + (m.isBot ? ' <span class="pill" style="background:rgba(255,255,255,0.06);">BOT</span>' : '') + '</span><span class="transcript-time">' + formatDateTime(m.timestamp) + '</span></div>' +
          (m.content ? '<div class="transcript-content">' + escapeHtml(m.content) + '</div>' : '') +
          embeds + attachments +
        '</div>' +
      '</div>';
    }).join('') || '<p style="color:var(--muted);font-size:13px;">No messages captured for this ticket.</p>';
  }

  const transcriptModal = document.getElementById('transcriptModal');
  const transcriptTitle = document.getElementById('transcriptTitle');
  const transcriptMeta = document.getElementById('transcriptMeta');
  const transcriptMessages = document.getElementById('transcriptMessages');
  function openTranscript(channelId) {
    transcriptTitle.textContent = 'Loading transcript…';
    transcriptMeta.innerHTML = '';
    transcriptMessages.innerHTML = '';
    transcriptModal.classList.add('active');
    callAdmin('ticketArchive.get', { channelId: channelId }).then(function (d) {
      if (!d || !d.ok) {
          transcriptTitle.textContent = 'Failed to load transcript';
          return;
      }
      const t = d.ticket;
      transcriptTitle.innerHTML = (t.isPriority ? '<span class="priority-flag" title="Priority ticket"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg></span>' : '') + escapeHtml(t.channelName || t.channelId);
      transcriptMeta.innerHTML =
        (t.isPriority ? '<span class="pill priority">Priority</span>' : '') +
        '<span>Created by <strong>' + userLink(t.createdBy, t.createdByUsername || t.createdBy || '—') + '</strong> · ' + formatDateTime(t.createdAt) + '</span>' +
        (t.claimedByUsername ? '<span>Claimed by <strong>' + userLink(t.claimedBy, t.claimedByUsername) + '</strong></span>' : '') +
        (t.closedByUsername ? '<span>Closed by <strong>' + userLink(t.closedBy, t.closedByUsername) + '</strong>' + (t.closeReason ? ' — ' + escapeHtml(t.closeReason) : '') + '</span>' : '');
      transcriptMessages.innerHTML = renderTranscriptMessagesHtml(t.messages || []);
    });
  }
  document.getElementById('transcriptCloseBtn').addEventListener('click', function () {
      transcriptModal.classList.remove('active');
  });
  transcriptModal.addEventListener('click', function (e) {
      if (e.target === transcriptModal) transcriptModal.classList.remove('active');
  });

  const liveTicketModal = document.getElementById('liveTicketModal');
  const liveTicketTitle = document.getElementById('liveTicketTitle');
  const liveTicketMeta = document.getElementById('liveTicketMeta');
  const liveTicketMessages = document.getElementById('liveTicketMessages');
  function openLiveTicket(channelId) {
    liveTicketTitle.textContent = 'Loading ticket…';
    liveTicketMeta.innerHTML = '';
    liveTicketMessages.innerHTML = '';
    liveTicketModal.classList.add('active');
    callAdmin('tickets.get', { channelId: channelId }).then(function (d) {
      if (!d || !d.ok) {
          liveTicketTitle.textContent = 'Failed to load ticket';
          return;
      }
      const t = d.ticket;
      liveTicketTitle.innerHTML = (t.isPriority ? '<span class="priority-flag" title="Priority ticket"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/></svg></span>' : '') + escapeHtml(t.channelName || t.channelId);
      liveTicketMeta.innerHTML =
        (t.isPriority ? '<span class="pill priority">Priority</span>' : '') +
        '<span>Category: <strong>' + escapeHtml(t.category || '—') + '</strong></span>' +
        '<span>Created by <strong>' + userLink(t.createdBy, t.createdBy || '—') + '</strong></span>' +
        (t.claimedBy ? '<span>Claimed by <strong>' + userLink(t.claimedBy, t.claimedBy) + '</strong></span>' : '<span>Unclaimed</span>') +
        ticketActionButtons({ id: t.channelId, claimedBy: t.claimedBy, name: t.channelName });
      liveTicketMessages.innerHTML = renderTranscriptMessagesHtml(t.messages || []);
      liveTicketMessages.scrollTop = liveTicketMessages.scrollHeight;
      bindTicketActionButtons(liveTicketMeta, function () {
          loadTickets();
          openLiveTicket(channelId);
      });
    });
  }
  document.getElementById('liveTicketCloseBtn').addEventListener('click', function () {
      liveTicketModal.classList.remove('active');
  });
  liveTicketModal.addEventListener('click', function (e) {
      if (e.target === liveTicketModal) liveTicketModal.classList.remove('active');
  });
  function showGate(id) {
    document.querySelectorAll('.gate-screen').forEach(function (el) {
        el.classList.toggle('active', el.id === id);
    });
    document.getElementById('appShell').classList.remove('active');
  }
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - base64String.length % 4) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; i++) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
  }

  function isMobileDevice() {
    return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  }
  function isStandaloneMode() {
    return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  }

  const ADD_HOME_SCREEN_DISMISSED_KEY = 'frostAdminAddHomeScreenDismissed';
  function maybeShowAddHomeScreenPrompt() {
    if (!isMobileDevice() || isStandaloneMode()) return;
    try {
        if (localStorage.getItem(ADD_HOME_SCREEN_DISMISSED_KEY)) return;
    } catch (e) {}
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    const isAndroid = /Android/i.test(navigator.userAgent);
    const steps = isIOS
      ? ['Tap the Share button in Safari\'s toolbar.', 'Scroll down and tap "Add to Home Screen".', 'Tap "Add" in the top-right corner.']
      : isAndroid
        ? ['Tap the ⋮ menu in your browser.', 'Tap "Add to Home screen" (or "Install app").', 'Confirm by tapping "Add" / "Install".']
        : ['Open your browser\'s menu.', 'Look for "Add to Home Screen" or "Install app".', 'Confirm the install.'];
    const list = document.getElementById('homeScreenSteps');
    list.innerHTML = steps.map(function (s) {
        return '<li><span>' + escapeHtml(s) + '</span></li>';
    }).join('');
    document.getElementById('addHomeScreenModal').classList.add('active');
  }
  document.getElementById('addHomeScreenGotItBtn').addEventListener('click', function () {
    document.getElementById('addHomeScreenModal').classList.remove('active');
    try {
        localStorage.setItem(ADD_HOME_SCREEN_DISMISSED_KEY, '1');
    } catch (e) {}
  });
  document.getElementById('addHomeScreenModal').addEventListener('click', function (e) {
    if (e.target === document.getElementById('addHomeScreenModal')) {
      e.currentTarget.classList.remove('active');
      try {
          localStorage.setItem(ADD_HOME_SCREEN_DISMISSED_KEY, '1');
      } catch (err) {}
    }
  });

  function checkForAppUpdate() {
    if (!isMobileDevice() || !isStandaloneMode()) return;
    fetch('version.json', { cache: 'no-store' }).then(function (r) {
        return r.json();
    }).then(function (d) {
      if (!d || !d.version || d.version === APP_VERSION) return;
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const steps = isIOS
        ? ['Long-press the Frost Admin icon on your Home Screen.', 'Tap "Remove App" → "Delete App".', 'Open Safari, go to admin.frostclient.eu, and add it to your Home Screen again.']
        : ['Long-press the Frost Admin icon on your Home Screen.', 'Tap "Remove" / "Uninstall".', 'Open your browser, go to admin.frostclient.eu, and add it to your Home Screen again.'];
      const list = document.getElementById('appUpdateSteps');
      list.innerHTML = steps.map(function (s) {
          return '<li><span>' + escapeHtml(s) + '</span></li>';
      }).join('');
      document.getElementById('appUpdateModal').classList.add('active');
    }).catch(function () {});
  }
  document.getElementById('appUpdateGotItBtn').addEventListener('click', function () {
    document.getElementById('appUpdateModal').classList.remove('active');
  });
  document.getElementById('appUpdateModal').addEventListener('click', function (e) {
    if (e.target === document.getElementById('appUpdateModal')) e.currentTarget.classList.remove('active');
  });

  function subscribeToPush(registration) {
    return registration.pushManager.getSubscription().then(function (existing) {
      if (existing) return existing;
      return callAdmin('push.publicKey').then(function (d) {
        if (!d || !d.ok || !d.publicKey) return null;
        return registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(d.publicKey)
        });
      });
    }).then(function (sub) {
      if (sub) callAdmin('push.subscribe', { subscription: sub.toJSON() });
    });
  }

  function initPushNotifications() {
    if (!isMobileDevice() || !isStandaloneMode()) return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    navigator.serviceWorker.register('sw.js').then(function (registration) {
      if (Notification.permission === 'granted') {
        subscribeToPush(registration);
        return;
      }
      if (Notification.permission === 'denied') return;
      askConfirm('Enable notifications?', 'Get notified on this device even when Frost Admin is closed.', { tone: 'primary', okLabel: 'Enable' }, function () {
        return Notification.requestPermission().then(function (permission) {
          if (permission === 'granted') subscribeToPush(registration);
        });
      });
    }).catch(function () {});
  }

  function unsubscribeFromPush(registration) {
    return registration.pushManager.getSubscription().then(function (sub) {
      if (!sub) return;
      const endpoint = sub.endpoint;
      return sub.unsubscribe().then(function () {
          callAdmin('push.unsubscribe', { endpoint: endpoint });
      });
    });
  }

  const PUSH_TYPE_DEFS = [
    { type: 'new_review', label: 'New reviews', desc: 'A player leaves a new review on the website.', gate: 'management' },
    { type: 'warn', label: 'Warnings', desc: 'You personally receive a staff warning.', gate: null },
    { type: 'reputation_received', label: 'New reputation', desc: 'Someone gives you +rep in the reputation channel.', gate: null },
    { type: 'priority_ticket_created', label: 'Priority ticket opened', desc: 'A Booster or Lite member opens a ticket that needs a fast reply.', gate: null },
    { type: 'excuse_submitted', label: 'New excuse submitted', desc: 'A staff member submits an excuse for review.', gate: 'highStaff' },
    { type: 'excuse_decided', label: 'Your excuse decided', desc: 'An excuse you submitted gets approved or rejected.', gate: null },
    { type: 'staff_app_submitted', label: 'New staff application', desc: 'Someone applies for the staff team on the website.', gate: 'highStaff' },
    { type: 'partner_signup_logged', label: 'New Media partner signup', desc: 'Someone signs up for (or is granted) the Media creator tier.', gate: 'management' },
    { type: 'partner_rankup_submitted', label: 'New rank-up request', desc: 'A creator requests a rank-up to Partner or Partner+.', gate: 'highStaff' },
    { type: 'partner_email_submitted', label: 'New partner email', desc: 'Partner Management writes an email that needs your review before it goes out.', gate: 'management' },
    { type: 'launcher_appeal_submitted', label: 'New ban appeal', desc: 'A banned player appeals a launcher ban on the website.', gate: 'management' },
    { type: 'scam_report', label: 'New scam report', desc: 'Someone reports a suspected scam message for review.', gate: null },
    { type: 'inactivity_reminder', label: 'Inactivity reminder', desc: 'You\'ve been inactive for 2+ days with no excuse on file.', gate: null }
  ];

  function saveSettingsTypePreferences() {
    const prefs = {};
    document.querySelectorAll('.settings-type-toggle').forEach(function (el) {
        prefs[el.dataset.type] = el.checked;
    });
    callAdmin('push.setPreferences', { preferences: prefs });
  }

  function renderSettingsTypes(prefs) {
    const container = document.getElementById('settingsTypes');
    const visible = PUSH_TYPE_DEFS.filter(function (d) {
      if (d.gate === 'management') return canPublishContent;
      if (d.gate === 'highStaff') return canReviewApplications;
      return true;
    });
    container.innerHTML = visible.map(function (d) {
      const checked = prefs[d.type] !== false;
      return '<div class="settings-row">' +
        '<div class="settings-row-label"><div class="settings-row-title">' + escapeHtml(d.label) + '</div><div class="settings-row-sub">' + escapeHtml(d.desc) + '</div></div>' +
        '<label class="switch"><input type="checkbox" class="settings-type-toggle" data-type="' + d.type + '"' + (checked ? ' checked' : '') + '/><span class="switch-track"></span></label>' +
        '</div>';
    }).join('');
    container.querySelectorAll('.settings-type-toggle').forEach(function (el) {
      el.addEventListener('change', saveSettingsTypePreferences);
    });
  }

  function openSettingsModal() {
    document.getElementById('settingsModal').classList.add('active');
    const warningEl = document.getElementById('settingsPermissionWarning');
    const masterToggle = document.getElementById('settingsMasterToggle');
    const typesContainer = document.getElementById('settingsTypes');

    const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    if (!supported) {
      warningEl.style.display = 'none';
      masterToggle.disabled = true;
      masterToggle.checked = false;
      typesContainer.innerHTML = '<div class="settings-row-sub">Push notifications aren\'t supported in this browser.</div>';
      return;
    }

    if (Notification.permission === 'denied') {
      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const isAndroid = /Android/i.test(navigator.userAgent);
      const howTo = isIOS
        ? 'Open the iPhone Settings app → Notifications → Frost Admin → turn Allow Notifications back on.'
        : isAndroid
          ? 'Open your browser\'s site settings for this page → Notifications → Allow.'
          : 'Check your browser\'s site settings for this page and re-allow notifications.';
      warningEl.innerHTML = '<strong>Notifications are blocked.</strong>' + escapeHtml(howTo);
      warningEl.style.display = '';
      masterToggle.disabled = true;
      masterToggle.checked = false;
    } else {
      warningEl.style.display = 'none';
      masterToggle.disabled = false;
    }

    navigator.serviceWorker.register('sw.js').then(function (registration) {
      return registration.pushManager.getSubscription().then(function (sub) {
        masterToggle.checked = !!sub && Notification.permission === 'granted';
        masterToggle.onchange = function () {
          if (masterToggle.checked) {
            (Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission()).then(function (permission) {
              if (permission === 'granted') subscribeToPush(registration);
              else masterToggle.checked = false;
            });
          } else {
            unsubscribeFromPush(registration);
          }
        };
      });
    }).catch(function () {});

    callAdmin('push.getPreferences').then(function (d) {
      renderSettingsTypes((d && d.ok && d.preferences) || {});
    });
  }

  document.getElementById('settingsBtn').addEventListener('click', openSettingsModal);
  document.getElementById('settingsCloseBtn').addEventListener('click', function () {
    document.getElementById('settingsModal').classList.remove('active');
  });
  document.getElementById('settingsModal').addEventListener('click', function (e) {
    if (e.target === document.getElementById('settingsModal')) e.currentTarget.classList.remove('active');
  });

  const PENDING_ACTION_KEY = 'frostAdminPendingAction';
  function showApp(user) {
    document.querySelectorAll('.gate-screen').forEach(function (el) {
        el.classList.remove('active');
    });
    document.getElementById('appShell').classList.add('active');
    document.getElementById('userAvatar').src = avatarUrl(user.id, user.avatar);
    document.getElementById('userName').textContent = user.name || user.username || 'Owner';
    let pendingAction = '';
    try {
        pendingAction = sessionStorage.getItem(PENDING_ACTION_KEY) || '';
        sessionStorage.removeItem(PENDING_ACTION_KEY);
    } catch (e) {}
    if (pendingAction === 'writeExcuse') {
      showView('excuses');
      openExcuseModal();
    } else {
      showView('overview');
    }
    startNotifPolling();
    maybeShowAddHomeScreenPrompt();
    initPushNotifications();
    document.getElementById('settingsBtn').style.display = isMobileDevice() ? 'flex' : 'none';
    checkForAppUpdate();
    setInterval(checkForAppUpdate, 30 * 60 * 1000);
  }

  function startLogin() {
    let csrfState = '';
    try {
      const buf = new Uint8Array(16);
      crypto.getRandomValues(buf);
      csrfState = Array.from(buf).map(function (b) {
          return b.toString(16).padStart(2, '0');
      }).join('');
      sessionStorage.setItem(OAUTH_STATE_KEY, csrfState);
    } catch (e) {}
    const url = 'https://discord.com/oauth2/authorize'
      + '?client_id=' + encodeURIComponent(DISCORD_CLIENT_ID)
      + '&response_type=code'
      + '&redirect_uri=' + encodeURIComponent(DISCORD_REDIRECT_URI)
      + '&scope=' + encodeURIComponent('identify')
      + '&state=' + csrfState;
    window.location.href = url;
  }
  function showGateError(msg) {
    document.getElementById('gateErrorText').textContent = msg;
    showGate('gateError');
  }

  document.getElementById('loginBtn').addEventListener('click', startLogin);
  document.getElementById('forbiddenBackBtn').addEventListener('click', function () {
      clearToken();
      startLogin();
  });
  document.getElementById('errorRetryBtn').addEventListener('click', function () {
      window.location.reload();
  });
  document.getElementById('logoutBtn').addEventListener('click', function () {
    clearToken();
    showGate('gateLogin');
  });

  const PARTNER_LINK_LABELS = { website: 'Website', discord: 'Discord', youtube: 'YouTube', tiktok: 'TikTok', twitch: 'Twitch', kick: 'Kick', x: 'X', instagram: 'Instagram', store: 'Store' };
  const PARTNER_PAGE_ERRORS = { missing_name: 'Fill in the name.', bad_link: 'One of the links is not a valid URL.', missing_server_ip: 'Fill in the server IP so players can join from the partner page.', bad_server_ip: 'The server IP can only contain letters, numbers, dots, dashes and a port.', bad_image: 'That image could not be used.', image_too_large: 'The image is larger than 3 MB.', too_many: 'The page already has the maximum number of partners.' };
  let partnerPageEntries = [];
  let partnerPageEditing = null;
  let partnerPageImage = '';
  let partnerPageDiscordId = null;
  function partnerPageReset() {
    partnerPageEditing = null;
    partnerPageImage = '';
    partnerPageDiscordId = null;
    document.getElementById('ppType').value = 'creator';
    document.getElementById('ppName').value = '';
    document.getElementById('ppDescription').value = '';
    document.getElementById('ppServerIp').value = '';
    document.getElementById('ppFeatured').checked = false;
    document.getElementById('ppImageFile').value = '';
    document.querySelectorAll('.pp-link').forEach(function (el) {
        el.value = '';
    });
    partnerPageSyncForm();
  }
  function partnerPageImageUrl(image) {
    if (!image) return '';
    return image.indexOf('https://') === 0 ? image : 'https://cdn.frostclient.eu/site/partners/img/' + image;
  }
  function partnerPageSyncForm() {
    const isServer = document.getElementById('ppType').value === 'server';
    document.getElementById('ppServerIpField').hidden = !isServer;
    const preview = document.getElementById('ppImagePreview');
    preview.hidden = !partnerPageImage;
    if (partnerPageImage) preview.src = partnerPageImageUrl(partnerPageImage);
    document.getElementById('ppImageClear').hidden = !partnerPageImage;
    document.getElementById('partnerPageFormTitle').textContent = partnerPageEditing ? 'Edit ' + partnerPageEditing.name : 'Add a partner';
    document.querySelector('#ppSaveBtn .btn-label').textContent = partnerPageEditing ? 'Save changes' : 'Add partner';
    document.getElementById('ppCancelBtn').hidden = !partnerPageEditing;
  }
  function partnerPageFill(entry) {
    partnerPageReset();
    partnerPageEditing = entry && entry.id ? entry : null;
    partnerPageImage = (entry && entry.image) || '';
    partnerPageDiscordId = (entry && entry.discordId) || null;
    document.getElementById('ppType').value = (entry && entry.type) || 'creator';
    document.getElementById('ppName').value = (entry && entry.name) || '';
    document.getElementById('ppDescription').value = (entry && entry.description) || '';
    document.getElementById('ppServerIp').value = (entry && entry.serverIp) || '';
    document.getElementById('ppFeatured').checked = !!(entry && entry.featured);
    document.querySelectorAll('.pp-link').forEach(function (el) {
        el.value = (entry && entry.links && entry.links[el.dataset.key]) || '';
    });
    partnerPageSyncForm();
    selectTabFor(document.getElementById('partnerPageFormPanel'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function partnerPageGuessLinkKey(url) {
    const u = String(url || '').toLowerCase();
    if (u.indexOf('youtube.com') !== -1 || u.indexOf('youtu.be') !== -1) return 'youtube';
    if (u.indexOf('tiktok.com') !== -1) return 'tiktok';
    if (u.indexOf('twitch.tv') !== -1) return 'twitch';
    if (u.indexOf('kick.com') !== -1) return 'kick';
    if (u.indexOf('instagram.com') !== -1) return 'instagram';
    if (u.indexOf('x.com') !== -1 || u.indexOf('twitter.com') !== -1) return 'x';
    if (u.indexOf('discord.gg') !== -1 || u.indexOf('discord.com') !== -1) return 'discord';
    return 'website';
  }
  document.addEventListener('error', function (e) {
    if (e.target && e.target.classList && e.target.classList.contains('partner-page-thumb')) e.target.removeAttribute('src');
  }, true);

  function renderPartnerPage(d) {
    partnerPageEntries = d.entries || [];
    const list = document.getElementById('partnerPageList');
    const creators = partnerPageEntries.filter(function (e) { return e.type === 'creator'; }).length;
    document.getElementById('partnerPageMeta').textContent = partnerPageEntries.length ? partnerPageEntries.length + ' on the page · ' + creators + ' creators · ' + (partnerPageEntries.length - creators) + ' servers · ' + partnerPageEntries.filter(function (e) { return e.featured; }).length + ' on the homepage' : 'No partners on the page yet. Add one in the Add or edit tab.';
    list.innerHTML = partnerPageEntries.map(function (e, i) {
      const links = Object.keys(e.links || {}).map(function (k) { return PARTNER_LINK_LABELS[k] || k; }).join(' · ');
      return '<div class="partner-page-row" data-id="' + escapeHtml(e.id) + '">' +
        (e.imageUrl ? '<img class="partner-page-thumb" src="' + escapeHtml(e.imageUrl) + '" alt=""/>' : '<div class="partner-page-thumb partner-page-thumb--empty">' + escapeHtml(e.name.charAt(0).toUpperCase()) + '</div>') +
        '<div class="partner-page-info"><div class="partner-page-name">' + escapeHtml(e.name) + ' <span class="pill">' + (e.type === 'server' ? 'Server' : 'Creator') + '</span>' + (e.featured ? ' <span class="pill accepted">Homepage</span>' : '') + '</div>' +
        '<div class="partner-page-sub">' + escapeHtml(e.type === 'server' && e.serverIp ? e.serverIp + (links ? ' · ' + links : '') : links || 'No links') + '</div></div>' +
        '<div class="partner-page-actions">' +
          '<button type="button" class="btn-small" data-pp-move="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="Move up">↑</button>' +
          '<button type="button" class="btn-small" data-pp-move="1"' + (i === partnerPageEntries.length - 1 ? ' disabled' : '') + ' aria-label="Move down">↓</button>' +
          '<button type="button" class="btn-small" data-pp-edit>Edit</button>' +
          '<button type="button" class="btn-small danger" data-pp-delete>Delete</button>' +
        '</div></div>';
    }).join('');
    list.querySelectorAll('.partner-page-row').forEach(function (row) {
      const entry = partnerPageEntries.find(function (e) { return e.id === row.dataset.id; });
      row.querySelector('[data-pp-edit]').addEventListener('click', function () {
          partnerPageFill(entry);
      });
      row.querySelector('[data-pp-delete]').addEventListener('click', function () {
        askConfirm('Remove ' + entry.name + '?', 'They disappear from the partner page and the homepage right away.', {}, function () {
          return callAdmin('partnerShowcase.delete', { id: entry.id }).then(function (r) {
            if (r && r.ok) {
                showToast('Partner removed.', 'success');
                if (partnerPageEditing && partnerPageEditing.id === entry.id) partnerPageReset();
                loadPartnerPage();
            }
            else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
          });
        });
      });
      row.querySelectorAll('[data-pp-move]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const ids = partnerPageEntries.map(function (e) { return e.id; });
          const from = ids.indexOf(entry.id);
          const to = from + Number(btn.dataset.ppMove);
          if (to < 0 || to >= ids.length) return;
          ids.splice(to, 0, ids.splice(from, 1)[0]);
          callAdmin('partnerShowcase.reorder', { ids: ids }).then(function (r) {
            if (r && r.ok) loadPartnerPage();
            else showToast('Failed: ' + (r && r.error || 'unknown error'), 'error');
          });
        });
      });
    });
    const candidates = d.candidates || [];
    const box = document.getElementById('partnerPageCandidates');
    box.innerHTML = candidates.length ? candidates.map(function (c, i) {
      return '<div class="partner-page-row">' +
        (c.avatar ? '<img class="partner-page-thumb" src="' + escapeHtml(c.avatar) + '" alt=""/>' : '<div class="partner-page-thumb partner-page-thumb--empty">' + escapeHtml(c.name.charAt(0).toUpperCase()) + '</div>') +
        '<div class="partner-page-info"><div class="partner-page-name">' + escapeHtml(c.name) + '</div><div class="partner-page-sub">' + escapeHtml(c.socialLink || 'No link from signup') + '</div></div>' +
        '<div class="partner-page-actions"><button type="button" class="btn-small" data-pp-add="' + i + '">Add</button></div></div>';
    }).join('') : '<p style="color:var(--muted);font-size:13px;">Every creator is already on the page.</p>';
    box.querySelectorAll('[data-pp-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const c = candidates[Number(btn.dataset.ppAdd)];
        const links = {};
        if (c.socialLink) links[partnerPageGuessLinkKey(c.socialLink)] = c.socialLink;
        partnerPageFill({ type: 'creator', name: c.name, image: c.avatar || '', links: links, discordId: c.discordId });
      });
    });
  }
  function loadPartnerPage() {
    if (!canPublishContent) return Promise.resolve();
    return callAdmin('partnerShowcase.list').then(function (d) {
      if (d && d.ok) renderPartnerPage(d);
      else if (d && d.error) showToast('Could not load partners: ' + d.error, 'error');
    });
  }
  document.getElementById('ppType').addEventListener('change', partnerPageSyncForm);
  document.getElementById('ppCancelBtn').addEventListener('click', partnerPageReset);
  document.getElementById('ppImageClear').addEventListener('click', function () {
    partnerPageImage = '';
    document.getElementById('ppImageFile').value = '';
    partnerPageSyncForm();
  });
  document.getElementById('ppImageFile').addEventListener('change', function () {
    const input = this;
    const file = input.files && input.files[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
        showToast(PARTNER_PAGE_ERRORS.image_too_large, 'error');
        input.value = '';
        return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      fetch('https://api.frostclient.eu/admin/partner-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: loadToken(), dataUrl: reader.result })
      }).then(function (r) {
          return r.json();
      }).then(function (r) {
        if (r && r.ok) {
            partnerPageImage = r.image;
            partnerPageSyncForm();
            showToast('Image uploaded.', 'success');
        } else showToast(PARTNER_PAGE_ERRORS[r && r.error] || 'Upload failed.', 'error');
      }).catch(function () {
          showToast('Upload failed. Check your connection.', 'error');
      });
    };
    reader.readAsDataURL(file);
  });
  document.getElementById('ppSaveBtn').addEventListener('click', function () {
    const btn = this;
    const links = {};
    document.querySelectorAll('.pp-link').forEach(function (el) {
      if (el.value.trim()) links[el.dataset.key] = el.value.trim();
    });
    const entry = {
      id: partnerPageEditing ? partnerPageEditing.id : undefined,
      type: document.getElementById('ppType').value,
      name: document.getElementById('ppName').value,
      description: document.getElementById('ppDescription').value,
      serverIp: document.getElementById('ppServerIp').value,
      featured: document.getElementById('ppFeatured').checked,
      image: partnerPageImage,
      links: links,
      discordId: partnerPageDiscordId,
      order: partnerPageEditing ? partnerPageEditing.order : undefined
    };
    setBtnLoading(btn, true);
    callAdmin('partnerShowcase.save', { entry: entry }).then(function (r) {
      setBtnLoading(btn, false);
      if (r && r.ok) {
          showToast(partnerPageEditing ? 'Partner updated.' : 'Partner added.', 'success');
          partnerPageReset();
          loadPartnerPage();
          selectTabFor(document.getElementById('partnerPageList'));
      }
      else showToast(PARTNER_PAGE_ERRORS[r && r.error] || ('Failed: ' + (r && r.error || 'unknown error')), 'error');
    });
  });
  (function init() {
    const params = new URLSearchParams(window.location.search);

    if (params.has('writeExcuse')) {
      try {
          sessionStorage.setItem(PENDING_ACTION_KEY, 'writeExcuse');
      } catch (e) {}
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('writeExcuse');
      window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
    }

    if (params.has('code')) {
      const code = params.get('code');
      const returnedState = params.get('state') || '';
      let storedState = '';
      try {
          storedState = sessionStorage.getItem(OAUTH_STATE_KEY) || '';
      } catch (e) {}
      try {
          sessionStorage.removeItem(OAUTH_STATE_KEY);
      } catch (e) {}

      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('code');
      cleanUrl.searchParams.delete('state');
      window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);

      if (!storedState || returnedState !== storedState) {
        showGateError('Sign-in session mismatch. Please try again.');
        return;
      }

      fetch('https://api.frostclient.eu/launcher/discord-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code, redirectUri: DISCORD_REDIRECT_URI }),
        cache: 'no-store'
      })
        .then(function (r) {
            return r.json();
        })
        .then(function (data) {
          if (!data.ok || !data.gameToken) {
              showGateError('Discord sign-in failed. Please try again.');
              return;
          }
          saveToken(data.gameToken);
          showApp(data.user);
        })
        .catch(function () {
            showGateError('Network error while contacting the server. Please try again.');
        });
      return;
    }

    if (params.has('error')) {
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('error');
      cleanUrl.searchParams.delete('error_description');
      cleanUrl.searchParams.delete('state');
      window.history.replaceState(null, '', cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);
      showGate('gateLogin');
      return;
    }

    const token = loadToken();
    if (!token) {
        showGate('gateLogin');
        return;
    }

    callAdmin('overview').then(function (d) {
      if (d && d.ok) {
        showApp(d.user || { id: '', username: 'Owner', name: 'Owner', avatar: null });
      } else if (d && d.error === 'forbidden') {
        showGate('gateForbidden');
      } else {
        showGate('gateLogin');
      }
    }).catch(function () {
        showGate('gateLogin');
    });
  })();
  (function () {
    const canvas = document.getElementById('snowCanvas');
    const ctx = canvas.getContext('2d');
    let W, H, particles = [];
    function resizeCanvas() {
      W = canvas.width = window.innerWidth;
      H = canvas.height = window.innerHeight;
    }
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    for (let i = 0; i < 60; i++) particles.push({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: Math.random() * 1.4 + 0.5,
      speed: Math.random() * 0.35 + 0.1,
      drift: (Math.random() - 0.5) * 0.25,
      opacity: Math.random() * 0.35 + 0.08
    });
    (function animateParticles() {
      ctx.clearRect(0, 0, W, H);
      for (const p of particles) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(168,230,248,' + p.opacity + ')';
        ctx.fill();
        p.y += p.speed; p.x += p.drift;
        if (p.y > H + 10) {
            p.y = -10;
            p.x = Math.random() * W;
        }
        if (p.x > W + 10) p.x = -10;
        if (p.x < -10) p.x = W + 10;
      }
      requestAnimationFrame(animateParticles);
    })();

    const cursorGlow = document.getElementById('cursorGlow');
    const HALF = 280;
    document.addEventListener('mousemove', function (e) {
      cursorGlow.style.transform = 'translate(' + (e.clientX - HALF) + 'px,' + (e.clientY - HALF) + 'px)';
      cursorGlow.style.opacity = '1';
    });
    document.addEventListener('mouseleave', function () {
        cursorGlow.style.opacity = '0';
    });
  })();

  const INFO_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>';
  function uiStore(key, value) {
    try {
      if (value === undefined) return localStorage.getItem('frostAdminUi.' + key);
      localStorage.setItem('frostAdminUi.' + key, value);
    } catch (e) {}
    return null;
  }
  function enhancePanelHeads() {
    document.querySelectorAll('.panel-head').forEach(function (head) {
      if (head.dataset.enhanced) return;
      head.dataset.enhanced = '1';
      const h2 = head.querySelector(':scope > h2');
      if (!h2) return;
      const title = document.createElement('div');
      title.className = 'panel-title';
      head.insertBefore(title, h2);
      title.appendChild(h2);
      const sub = head.querySelector(':scope > .panel-sub');
      if (sub) title.appendChild(sub);
      const help = head.nextElementSibling && head.nextElementSibling.classList.contains('panel-help') ? head.nextElementSibling : null;
      if (!help) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'panel-help-btn';
      btn.title = 'What is this?';
      btn.setAttribute('aria-expanded', 'false');
      btn.innerHTML = INFO_ICON;
      h2.appendChild(btn);
      btn.addEventListener('click', function () {
        const open = help.classList.toggle('open');
        btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  }
  function paneAvailable(pane) {
    return pane.style.display !== 'none';
  }
  function selectViewTab(view, index, remember) {
    const panes = view._tabPanes, buttons = view._tabButtons;
    if (!panes) return;
    if (!panes[index] || !paneAvailable(panes[index])) index = panes.findIndex(paneAvailable);
    if (index < 0) index = 0;
    view._tabIndex = index;
    panes.forEach(function (p, i) {
        p.classList.toggle('tab-off', i !== index);
    });
    buttons.forEach(function (b, i) {
      b.classList.toggle('active', i === index);
      b.setAttribute('aria-selected', i === index ? 'true' : 'false');
    });
    if (remember) {
        view._tabPreferred = index;
        uiStore('tab.' + view.id, String(index));
    }
  }
  function refreshViewTabs(view) {
    const panes = view._tabPanes;
    let visible = 0;
    panes.forEach(function (p, i) {
      const ok = paneAvailable(p);
      view._tabButtons[i].hidden = !ok;
      if (ok) visible++;
      const badgeId = p.dataset.tabBadge;
      if (badgeId) {
        const src = document.getElementById(badgeId), dst = view._tabButtons[i].querySelector('.view-tab-badge');
        const show = src && src.style.display !== 'none' && src.textContent.trim() && src.textContent.trim() !== '0';
        dst.textContent = show ? src.textContent.trim() : '';
        dst.hidden = !show;
      }
    });
    view._tabBar.hidden = visible < 2;
    const pref = view._tabPreferred;
    if (pref !== view._tabIndex && panes[pref] && paneAvailable(panes[pref])) selectViewTab(view, pref);
    else if (!panes[view._tabIndex] || !paneAvailable(panes[view._tabIndex])) selectViewTab(view, view._tabIndex);
  }
  function initViewTabs() {
    document.querySelectorAll('.view[data-tabs]').forEach(function (view) {
      const panes = Array.from(view.querySelectorAll(':scope > [data-tab]'));
      if (panes.length < 2) return;
      const bar = document.createElement('div');
      bar.className = 'view-tabs';
      bar.setAttribute('role', 'tablist');
      view._tabPanes = panes;
      view._tabBar = bar;
      view._tabButtons = panes.map(function (pane, i) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'view-tab';
        b.setAttribute('role', 'tab');
        b.innerHTML = '<span>' + escapeHtml(pane.dataset.tab) + '</span>' + (pane.dataset.tabBadge ? '<span class="view-tab-badge" hidden></span>' : '');
        b.addEventListener('click', function () {
            selectViewTab(view, i, true);
        });
        bar.appendChild(b);
        return b;
      });
      view.insertBefore(bar, panes[0]);
      const stored = parseInt(uiStore('tab.' + view.id), 10);
      view._tabPreferred = isNaN(stored) || stored >= panes.length ? 0 : stored;
      selectViewTab(view, view._tabPreferred);
      refreshViewTabs(view);
      const obs = new MutationObserver(function () {
          refreshViewTabs(view);
      });
      panes.forEach(function (p) {
        obs.observe(p, { attributes: true, attributeFilter: ['style'] });
        const badge = p.dataset.tabBadge && document.getElementById(p.dataset.tabBadge);
        if (badge) obs.observe(badge, { attributes: true, attributeFilter: ['style'], childList: true, characterData: true, subtree: true });
      });
    });
  }
  function selectTabFor(el) {
    const view = el && el.closest('.view[data-tabs]');
    if (!view || !view._tabPanes) return;
    const i = view._tabPanes.findIndex(function (p) {
        return p === el || p.contains(el);
    });
    if (i >= 0) selectViewTab(view, i, true);
  }
  function navGroupItems(label) {
    const items = [];
    let el = label.nextElementSibling;
    while (el && !el.classList.contains('nav-group-label')) {
      items.push(el);
      el = el.nextElementSibling;
    }
    return items;
  }
  function setNavGroupCollapsed(label, collapsed) {
    label.classList.toggle('collapsed', collapsed);
    label.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    navGroupItems(label).forEach(function (el) {
        el.classList.toggle('nav-collapsed', collapsed);
    });
    refreshNavGroupAlerts();
  }
  function refreshNavGroupAlerts() {
    document.querySelectorAll('#sidebarNav .nav-group-label').forEach(function (label) {
      const alert = label.classList.contains('collapsed') && navGroupItems(label).some(function (el) {
        if (el.style.display === 'none') return false;
        return Array.from(el.querySelectorAll('.nav-badge, .nav-dot')).some(function (b) {
            return b.style.display !== 'none';
        });
      });
      label.classList.toggle('has-alert', alert);
    });
  }
  function initNavGroups() {
    const collapsed = (uiStore('navCollapsed') || '').split('|').filter(Boolean);
    document.querySelectorAll('#sidebarNav .nav-group-label').forEach(function (label) {
      const name = label.textContent.trim();
      label.setAttribute('role', 'button');
      label.tabIndex = 0;
      label.insertAdjacentHTML('beforeend', '<svg class="nav-group-caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
      const toggle = function () {
        setNavGroupCollapsed(label, !label.classList.contains('collapsed'));
        const names = Array.from(document.querySelectorAll('#sidebarNav .nav-group-label.collapsed')).map(function (l) {
            return l.textContent.trim();
        });
        uiStore('navCollapsed', names.join('|'));
      };
      label.addEventListener('click', toggle);
      label.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            toggle();
        }
      });
      if (collapsed.indexOf(name) !== -1) setNavGroupCollapsed(label, true);
    });
    new MutationObserver(refreshNavGroupAlerts).observe(document.getElementById('sidebarNav'), { attributes: true, attributeFilter: ['style'], subtree: true });
  }
  function revealNavItem(view) {
    const item = document.querySelector('#sidebarNav .nav-item[data-view="' + view + '"]');
    if (!item || !item.classList.contains('nav-collapsed')) return;
    let label = item.previousElementSibling;
    while (label && !label.classList.contains('nav-group-label')) label = label.previousElementSibling;
    if (label) setNavGroupCollapsed(label, false);
  }
  enhancePanelHeads();
  initViewTabs();
  initNavGroups();
  window.addEventListener('scroll', function () {
    const header = document.querySelector('.content-header');
    if (header) header.classList.toggle('scrolled', window.scrollY > 8);
  }, { passive: true });
})();
