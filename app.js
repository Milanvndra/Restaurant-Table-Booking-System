/* =========================================================
   app.js — Restaurant Table Booking DApp
   Sections:
   1. Global variables
   2. Contract initialization
   3. MetaMask connection
   4. Network detection
   5. Account handling
   6. Table loading
   7. Table status checking
   8. Booking form handling
   9. Book table transaction
   10. Cancel booking transaction
   11. Dashboard statistics
   12. Error handling
   13. Toast notifications
   14. UI helpers
   15. Event listeners
   ========================================================= */

/* ============ 1. GLOBAL VARIABLES ============ */
let provider = null;
let signer = null;
let contract = null;
let currentAccount = null;
let currentChainId = null;
let totalTables = TOTAL_TABLES_FALLBACK;

// tableStates[n] = { status: 'available' | 'booked' | 'loading', }
let tableStates = {};
let selectedTable = null;

const els = {}; // cached DOM elements, filled on DOMContentLoaded

/* ============ 2. CONTRACT INITIALIZATION ============ */
function initReadOnlyProvider() {
  // A read-only fallback so the floor plan can render before a wallet connects.
  if (window.ethereum) {
    return new ethers.BrowserProvider(window.ethereum);
  }
  return null;
}

async function initContractWithSigner() {
  if (!provider) throw new Error("NO_PROVIDER");
  signer = await provider.getSigner();
  contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, signer);
}

function initContractReadOnly() {
  if (!provider) return;
  contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, provider);
}

/* ============ 3. METAMASK CONNECTION ============ */
async function connectWallet() {
  if (!window.ethereum) {
    showToast("MetaMask is not installed. Please install MetaMask to use blockchain booking.", "error");
    window.open("https://metamask.io/download/", "_blank", "noopener");
    return;
  }

  try {
    setButtonLoading(els.connectBtn, true, "Connecting…");
    provider = new ethers.BrowserProvider(window.ethereum);
    const accounts = await provider.send("eth_requestAccounts", []);
    if (!accounts || accounts.length === 0) throw new Error("NO_ACCOUNTS");

    currentAccount = accounts[0];
    const network = await provider.getNetwork();
    currentChainId = Number(network.chainId);

    await initContractWithSigner();

    updateWalletUI();
    updateNetworkUI();
    showToast("Wallet connected.", "success");

    await refreshAllTables();
  } catch (err) {
    handleError(err, "connect");
  } finally {
    setButtonLoading(els.connectBtn, false);
  }
}

/* ============ 4. NETWORK DETECTION ============ */
function isOnSepolia() {
  return currentChainId === SEPOLIA_CHAIN_ID_DEC;
}

async function switchToSepolia() {
  if (!window.ethereum) return;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
    });
  } catch (switchError) {
    // Chain not added to MetaMask yet
    if (switchError && switchError.code === 4902) {
      try {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [SEPOLIA_PARAMS],
        });
      } catch (addError) {
        handleError(addError, "network");
      }
    } else {
      handleError(switchError, "network");
    }
  }
}

function updateNetworkUI() {
  const onSepolia = isOnSepolia();
  els.networkBanner.hidden = currentAccount ? onSepolia : true;
  els.chainPill.hidden = !currentAccount;
  if (currentAccount) {
    els.chainLabel.textContent = onSepolia ? "Sepolia" : "Wrong Network";
    els.chainPill.style.color = onSepolia ? "var(--available)" : "var(--danger)";
  }
}

/* ============ 5. ACCOUNT HANDLING ============ */
function updateWalletUI() {
  if (currentAccount) {
    els.connectBtnText.textContent = shortenAddress(currentAccount);
    els.connectBtn.classList.add("connected");
  } else {
    els.connectBtnText.textContent = "Connect MetaMask";
    els.connectBtn.classList.remove("connected");
  }
}

async function handleAccountsChanged(accounts) {
  if (!accounts || accounts.length === 0) {
    currentAccount = null;
    signer = null;
    updateWalletUI();
    initContractReadOnly();
    showToast("Wallet disconnected.", "info");
    return;
  }
  currentAccount = accounts[0];
  try {
    await initContractWithSigner();
  } catch (e) { /* non-fatal */ }
  updateWalletUI();
  await refreshAllTables();
  showToast("Account switched.", "info");
}

async function handleChainChanged(chainIdHex) {
  currentChainId = parseInt(chainIdHex, 16);
  updateNetworkUI();
  if (provider) {
    provider = new ethers.BrowserProvider(window.ethereum);
    if (currentAccount) {
      try { await initContractWithSigner(); } catch (e) { /* ignore */ }
    } else {
      initContractReadOnly();
    }
  }
  await refreshAllTables();
}

/* ============ 6. TABLE LOADING ============ */
function buildTableGridSkeleton() {
  els.tablesGrid.innerHTML = "";
  els.tableNumberSelect.innerHTML = '<option value="" disabled selected>Select a table (or tap one on the floor plan)</option>';
  els.cancelTableSelect.innerHTML = '<option value="" disabled selected>Select your table</option>';

  for (let n = 1; n <= totalTables; n++) {
    tableStates[n] = { status: "loading" };

    const card = document.createElement("button");
    card.type = "button";
    card.className = "table-card is-loading";
    card.dataset.table = String(n);
    card.setAttribute("aria-label", `Table ${n}`);
    card.innerHTML = `
      <div class="table-icon">${n}</div>
      <span class="table-name">Table ${n}</span>
      <span class="table-status"><span class="skeleton"></span></span>
    `;
    card.addEventListener("click", () => onTableCardClick(n));
    els.tablesGrid.appendChild(card);

    const opt = document.createElement("option");
    opt.value = String(n);
    opt.textContent = `Table ${n}`;
    els.tableNumberSelect.appendChild(opt);

    const cancelOpt = document.createElement("option");
    cancelOpt.value = String(n);
    cancelOpt.textContent = `Table ${n}`;
    els.cancelTableSelect.appendChild(cancelOpt);
  }
}

async function loadTotalTables() {
  try {
    if (contract) {
      const total = await contract.getTotalTables();
      totalTables = Number(total);
    }
  } catch (e) {
    totalTables = TOTAL_TABLES_FALLBACK;
  }
  els.statTotal.textContent = String(totalTables);
  els.chainTotalTables.textContent = String(totalTables);
}

/* ============ 7. TABLE STATUS CHECKING ============ */
async function refreshAllTables() {
  if (!contract) {
    if (provider) initContractReadOnly();
    if (!contract) return;
  }

  await loadTotalTables();
  buildTableGridSkeleton();

  const checks = [];
  for (let n = 1; n <= totalTables; n++) {
    checks.push(refreshSingleTable(n, { silent: true }));
  }
  await Promise.all(checks);
  updateDashboardStats();
}

async function refreshSingleTable(tableNumber, { silent = false } = {}) {
  const card = els.tablesGrid.querySelector(`[data-table="${tableNumber}"]`);
  try {
    const statusText = await contract.getTableStatus(tableNumber);
    const isAvailable = statusText === "Available";
    tableStates[tableNumber] = { status: isAvailable ? "available" : "booked" };
    renderTableCard(tableNumber);
  } catch (e) {
    tableStates[tableNumber] = { status: "unknown" };
    if (card) {
      card.classList.remove("is-loading");
      card.querySelector(".table-status").textContent = "Unavailable";
    }
    if (!silent) handleError(e, "status");
  }
  updateDashboardStats();
}

function renderTableCard(tableNumber) {
  const card = els.tablesGrid.querySelector(`[data-table="${tableNumber}"]`);
  if (!card) return;
  const state = tableStates[tableNumber];

  card.classList.remove("is-loading", "is-available", "is-booked", "is-selected");
  const statusEl = card.querySelector(".table-status");

  if (state.status === "available") {
    card.classList.add("is-available");
    statusEl.textContent = "Available";
  } else if (state.status === "booked") {
    card.classList.add("is-booked");
    statusEl.textContent = "Booked";
  } else {
    statusEl.textContent = "Unknown";
  }

  if (selectedTable === tableNumber && state.status === "available") {
    card.classList.add("is-selected");
  }

  const opt = els.tableNumberSelect.querySelector(`option[value="${tableNumber}"]`);
  if (opt) opt.disabled = state.status !== "available";
}

/* ============ 8. BOOKING FORM HANDLING ============ */
function onTableCardClick(tableNumber) {
  const state = tableStates[tableNumber];
  if (!state) return;

  if (state.status === "booked") {
    showToast(`Table ${tableNumber} is already booked.`, "error");
    return;
  }
  if (state.status !== "available") {
    showToast("Still checking that table's status — try again in a moment.", "info");
    return;
  }

  selectedTable = tableNumber;
  els.tableNumberSelect.value = String(tableNumber);
  highlightSelectedTable();
  els.tableHint.textContent = `Table ${tableNumber} selected.`;
  els.tableHint.className = "form-hint is-ok";
  document.getElementById("book").scrollIntoView({ behavior: "smooth", block: "start" });
}

function highlightSelectedTable() {
  els.tablesGrid.querySelectorAll(".table-card").forEach((card) => {
    card.classList.remove("is-selected");
  });
  if (selectedTable) {
    const card = els.tablesGrid.querySelector(`[data-table="${selectedTable}"]`);
    if (card && tableStates[selectedTable]?.status === "available") {
      card.classList.add("is-selected");
    }
  }
}

function onTableSelectChange() {
  const val = parseInt(els.tableNumberSelect.value, 10);
  if (!Number.isNaN(val)) {
    selectedTable = val;
    highlightSelectedTable();
    els.tableHint.textContent = "";
  }
}

function validateBookingForm(data) {
  if (!data.customerName || !data.customerName.trim()) return "Please enter the customer name.";
  if (!data.mobileNumber || !data.mobileNumber.trim()) return "Please enter a mobile number.";
  if (!data.numberOfPeople || data.numberOfPeople < 1) return "Number of people must be greater than 0.";
  if (!data.bookingTime || !data.bookingTime.trim()) return "Please enter a booking time.";
  if (!data.tableNumber || data.tableNumber < 1 || data.tableNumber > totalTables) {
    return `Please choose a table between 1 and ${totalTables}.`;
  }
  return null;
}

/* ============ 9. BOOK TABLE TRANSACTION ============ */
async function handleBookingSubmit(e) {
  e.preventDefault();

  const formData = {
    customerName: els.customerName.value,
    mobileNumber: els.mobileNumber.value,
    numberOfPeople: parseInt(els.numberOfPeople.value, 10),
    bookingTime: els.bookingTime.value,
    tableNumber: parseInt(els.tableNumberSelect.value, 10),
  };

  resetProgressSteps();
  els.progressSteps.hidden = false;

  // Step 1: wallet connection
  setStep("wallet", "active");
  if (!currentAccount || !contract) {
    setStep("wallet", "error");
    showToast("Please connect your MetaMask wallet.", "error");
    return;
  }
  setStep("wallet", "done");

  // Step 2: network
  setStep("network", "active");
  if (!isOnSepolia()) {
    setStep("network", "error");
    showToast("Please switch to Sepolia Testnet.", "error");
    return;
  }
  setStep("network", "done");

  // Step 3: validation
  setStep("validate", "active");
  const validationError = validateBookingForm(formData);
  if (validationError) {
    setStep("validate", "error");
    showToast(validationError, "error");
    return;
  }
  setStep("validate", "done");

  // Step 4: availability re-check (prevents stale UI state)
  setStep("availability", "active");
  setButtonLoading(els.confirmBookingBtn, true, "Checking table…");
  try {
    const available = await contract.isTableAvailable(formData.tableNumber);
    if (!available) {
      setStep("availability", "error");
      showToast(`Table ${formData.tableNumber} is already booked.`, "error");
      await refreshSingleTable(formData.tableNumber);
      setButtonLoading(els.confirmBookingBtn, false);
      return;
    }
  } catch (err) {
    setStep("availability", "error");
    setButtonLoading(els.confirmBookingBtn, false);
    handleError(err, "availability");
    return;
  }
  setStep("availability", "done");

  // Step 5 & 6: send transaction, wait for MetaMask
  setStep("sign", "active");
  setButtonLoading(els.confirmBookingBtn, true, "Waiting for MetaMask confirmation…");
  let tx;
  try {
    tx = await contract.bookTable(
      formData.tableNumber,
      formData.customerName.trim(),
      formData.mobileNumber.trim(),
      formData.numberOfPeople,
      formData.bookingTime.trim()
    );
  } catch (err) {
    setStep("sign", "error");
    setButtonLoading(els.confirmBookingBtn, false);
    handleError(err, "booking");
    return;
  }
  setStep("sign", "done");

  // Step 7: submitted
  setStep("submit", "active");
  showToast("Booking transaction submitted.", "info");
  setButtonLoading(els.confirmBookingBtn, true, "Confirming transaction…");
  setStep("submit", "done");

  // Step 8: wait for confirmation
  setStep("confirm", "active");
  try {
    const receipt = await tx.wait();
    setStep("confirm", "done");

    showToast("Booking Confirmed!", "success");
    openConfirmationModal({
      table: formData.tableNumber,
      customer: formData.customerName.trim(),
      guests: formData.numberOfPeople,
      time: formData.bookingTime.trim(),
      txHash: receipt?.hash || tx.hash,
    });

    els.bookingForm.reset();
    selectedTable = null;
    els.tableHint.textContent = "";

    // Step 9: refresh all statuses
    await refreshAllTables();
  } catch (err) {
    setStep("confirm", "error");
    handleError(err, "booking");
  } finally {
    setButtonLoading(els.confirmBookingBtn, false);
    setTimeout(() => { els.progressSteps.hidden = true; }, 1200);
  }
}

/* ============ 10. CANCEL BOOKING TRANSACTION ============ */
async function handleCancelSubmit(e) {
  e.preventDefault();

  const tableNumber = parseInt(els.cancelTableSelect.value, 10);
  if (!tableNumber) {
    showToast("Please select a table to cancel.", "error");
    return;
  }
  if (!currentAccount || !contract) {
    showToast("Please connect your MetaMask wallet.", "error");
    return;
  }
  if (!isOnSepolia()) {
    showToast("Please switch to Sepolia Testnet.", "error");
    return;
  }

  const confirmed = await confirmDialog(
    "Cancel booking?",
    `Are you sure you want to cancel the booking for Table ${tableNumber}? This cannot be undone.`
  );
  if (!confirmed) {
    hideLoadingOverlay(); // safety net: guarantees no stuck overlay if dialog closes unexpectedly
    return;
  }

  setButtonLoading(els.cancelBookingBtn, true, "Waiting for MetaMask…");
  showLoadingOverlay("Waiting for MetaMask confirmation…");
  try {
    const tx = await contract.cancelBooking(tableNumber);
    showLoadingOverlay("Confirming transaction…");
    await tx.wait();

    showToast("Booking cancelled successfully.", "success");
    els.cancelForm.reset();
    await refreshAllTables();
  } catch (err) {
    handleError(err, "cancel");
  } finally {
    hideLoadingOverlay();
    setButtonLoading(els.cancelBookingBtn, false);
  }
}

/* ============ 11. DASHBOARD STATISTICS ============ */
function updateDashboardStats() {
  let available = 0, booked = 0, known = 0;
  for (let n = 1; n <= totalTables; n++) {
    const s = tableStates[n]?.status;
    if (s === "available") { available++; known++; }
    else if (s === "booked") { booked++; known++; }
  }
  els.statAvailable.textContent = known ? String(available) : "—";
  els.statBooked.textContent = known ? String(booked) : "—";
}

/* ============ 12. ERROR HANDLING ============ */
function handleError(err, context) {
  console.error(`[${context}]`, err);

  const raw = (err && (err.shortMessage || err.reason || err.message || "")) + "";
  let message = "Something went wrong. Please try again.";

  if (err && (err.code === 4001 || err.code === "ACTION_REJECTED" || /user rejected/i.test(raw))) {
    message = "Transaction rejected in MetaMask.";
  } else if (/insufficient funds/i.test(raw)) {
    message = "Insufficient Sepolia ETH to cover gas for this transaction.";
  } else if (/already booked/i.test(raw)) {
    message = "This table is already booked.";
  } else if (/not allowed to cancel|not booked/i.test(raw)) {
    message = "Cancellation failed. Only the wallet that created this booking can cancel it.";
  } else if (/table number must be|invalid table number/i.test(raw)) {
    message = "Invalid table number.";
  } else if (/customer name cannot be empty/i.test(raw)) {
    message = "Customer name cannot be empty.";
  } else if (/mobile number cannot be empty/i.test(raw)) {
    message = "Mobile number cannot be empty.";
  } else if (/number of people must be greater than 0/i.test(raw)) {
    message = "Number of people must be greater than 0.";
  } else if (/booking time cannot be empty/i.test(raw)) {
    message = "Booking time cannot be empty.";
  } else if (/could not detect network|network error|failed to fetch/i.test(raw)) {
    message = "Couldn't reach the Sepolia network. Check your connection and try again.";
  } else if (context === "connect" && /no ethereum/i.test(raw)) {
    message = "MetaMask is not installed. Please install MetaMask to use blockchain booking.";
  } else if (raw) {
    // Fall back to a trimmed, readable version of the raw message rather than a wall of JSON.
    const trimmed = raw.split("\n")[0].slice(0, 140);
    if (trimmed) message = trimmed;
  }

  showToast(message, "error");
}

/* ============ 13. TOAST NOTIFICATIONS ============ */
function showToast(message, type = "info", duration = 4200) {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateX(12px)";
    toast.style.transition = "opacity .2s ease, transform .2s ease";
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

/* ============ 14. UI HELPERS ============ */
function shortenAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

function setButtonLoading(btn, isLoading, label) {
  if (!btn) return;
  if (isLoading) {
    btn.dataset.originalText = btn.dataset.originalText || btn.textContent;
    btn.disabled = true;
    if (label) btn.textContent = label;
  } else {
    btn.disabled = false;
    if (btn.dataset.originalText) btn.textContent = btn.dataset.originalText;
  }
}

function resetProgressSteps() {
  els.progressSteps.querySelectorAll("li").forEach((li) => li.classList.remove("active", "done", "error"));
}
function setStep(stepKey, state) {
  const li = els.progressSteps.querySelector(`[data-step="${stepKey}"]`);
  if (!li) return;
  li.classList.remove("active", "done", "error");
  li.classList.add(state);
}

function openConfirmationModal({ table, customer, guests, time, txHash }) {
  els.modalTable.textContent = `Table ${table}`;
  els.modalCustomer.textContent = customer;
  els.modalGuests.textContent = String(guests);
  els.modalTime.textContent = time;

  if (txHash) {
    els.modalTxWrap.hidden = false;
    els.modalTxLink.href = `${ETHERSCAN_TX_BASE}${txHash}`;
  } else {
    els.modalTxWrap.hidden = true;
  }

  els.confirmModal.hidden = false;
}
function closeConfirmationModal() {
  els.confirmModal.hidden = true;
}

function confirmDialog(title, body) {
  return new Promise((resolve) => {
    document.getElementById("confirmDialogTitle").textContent = title;
    document.getElementById("confirmDialogBody").textContent = body;
    els.confirmDialog.hidden = false;

    const cleanup = (result) => {
      els.confirmDialog.hidden = true;
      els.confirmDialogOk.removeEventListener("click", onOk);
      els.confirmDialogCancel.removeEventListener("click", onCancel);
      resolve(result);
    };
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);

    els.confirmDialogOk.addEventListener("click", onOk);
    els.confirmDialogCancel.addEventListener("click", onCancel);
  });
}

function showLoadingOverlay(text) {
  els.loadingText.textContent = text || "Working…";
  els.loadingOverlay.hidden = false;
}
function hideLoadingOverlay() {
  els.loadingOverlay.hidden = true;
}

function initHeaderScroll() {
  let lastScroll = 0;
  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    els.siteHeader.style.boxShadow = y > 8 ? "0 8px 24px rgba(0,0,0,0.28)" : "none";
    lastScroll = y;
  });
}

/* ============ 15. EVENT LISTENERS / INIT ============ */
function cacheElements() {
  const ids = [
    "siteHeader", "mainNav", "navToggle", "connectBtn", "connectBtnText",
    "chainPill", "chainLabel", "networkBanner", "switchNetworkBtn",
    "statTotal", "statAvailable", "statBooked",
    "tablesGrid", "refreshTablesBtn",
    "bookingForm", "customerName", "mobileNumber", "numberOfPeople",
    "bookingTime", "tableNumber", "tableHint", "confirmBookingBtn", "progressSteps",
    "cancelForm", "cancelTableNumber", "cancelBookingBtn",
    "contractAddrShort", "chainTotalTables", "viewContractBtn",
    "confirmModal", "closeModalBtn", "modalTable", "modalCustomer",
    "modalGuests", "modalTime", "modalTxWrap", "modalTxLink", "modalDoneBtn",
    "confirmDialog", "confirmDialogCancel", "confirmDialogOk",
    "loadingOverlay", "loadingText", "toastContainer",
  ];
  ids.forEach((id) => { els[id] = document.getElementById(id); });
  els.tableNumberSelect = els.tableNumber;
  els.cancelTableSelect = els.cancelTableNumber;
}

function bindEvents() {
  els.connectBtn.addEventListener("click", connectWallet);
  els.switchNetworkBtn.addEventListener("click", switchToSepolia);
  els.refreshTablesBtn.addEventListener("click", () => refreshAllTables());

  els.navToggle.addEventListener("click", () => {
    const open = els.mainNav.classList.toggle("open");
    els.navToggle.setAttribute("aria-expanded", String(open));
  });
  els.mainNav.querySelectorAll("a").forEach((a) => {
    a.addEventListener("click", () => els.mainNav.classList.remove("open"));
  });

  els.tableNumberSelect.addEventListener("change", onTableSelectChange);
  els.bookingForm.addEventListener("submit", handleBookingSubmit);
  els.cancelForm.addEventListener("submit", handleCancelSubmit);

  els.closeModalBtn.addEventListener("click", closeConfirmationModal);
  els.modalDoneBtn.addEventListener("click", closeConfirmationModal);
  els.confirmModal.addEventListener("click", (e) => {
    if (e.target === els.confirmModal) closeConfirmationModal();
  });

  if (window.ethereum) {
    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);
    window.ethereum.on("disconnect", () => handleAccountsChanged([]));
  }
}

function setStaticChainInfo() {
  els.contractAddrShort.textContent = shortenAddress(CONTRACT_ADDRESS);
  els.viewContractBtn.href = `${ETHERSCAN_ADDRESS_BASE}${CONTRACT_ADDRESS}`;
}

async function tryEagerConnect() {
  if (!window.ethereum) {
    // No wallet: still show the floor plan as unavailable/informational state.
    els.tablesGrid.innerHTML = `<p style="grid-column:1/-1;color:var(--text-muted);text-align:center;">
      Install MetaMask to view live table availability and make a booking.
    </p>`;
    return;
  }

  provider = new ethers.BrowserProvider(window.ethereum);
  try {
    const accounts = await provider.send("eth_accounts", []); // does not prompt
    const network = await provider.getNetwork();
    currentChainId = Number(network.chainId);

    if (accounts && accounts.length > 0) {
      currentAccount = accounts[0];
      await initContractWithSigner();
    } else {
      initContractReadOnly();
    }
  } catch (e) {
    initContractReadOnly();
  }

  updateWalletUI();
  updateNetworkUI();
  await refreshAllTables();
}

function init() {
  cacheElements();
  bindEvents();
  setStaticChainInfo();
  initHeaderScroll();
  tryEagerConnect();
}

document.addEventListener("DOMContentLoaded", init);
