/* =========================================================
   config.js
   Contract address, ABI, and network constants.
   The ABI below is exactly what was provided — do not edit.
   ========================================================= */

const CONTRACT_ADDRESS = "0x6434a298dE0606Aefb6A76c7B28a51aB805a9075";

const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7"; // 11155111
const SEPOLIA_CHAIN_ID_DEC = 11155111;

const SEPOLIA_PARAMS = {
  chainId: SEPOLIA_CHAIN_ID_HEX,
  chainName: "Sepolia",
  nativeCurrency: { name: "Sepolia ETH", symbol: "ETH", decimals: 18 },
  rpcUrls: ["https://rpc.sepolia.org"],
  blockExplorerUrls: ["https://sepolia.etherscan.io"],
};

const ETHERSCAN_TX_BASE = "https://sepolia.etherscan.io/tx/";
const ETHERSCAN_ADDRESS_BASE = "https://sepolia.etherscan.io/address/";

const TOTAL_TABLES_FALLBACK = 15;

const CONTRACT_ABI = [
  {
    "inputs": [
      { "internalType": "uint256", "name": "_tableNumber", "type": "uint256" },
      { "internalType": "string", "name": "_customerName", "type": "string" },
      { "internalType": "string", "name": "_mobileNumber", "type": "string" },
      { "internalType": "uint256", "name": "_numberOfPeople", "type": "uint256" },
      { "internalType": "string", "name": "_bookingTime", "type": "string" }
    ],
    "name": "bookTable",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "_tableNumber", "type": "uint256" }
    ],
    "name": "cancelBooking",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "uint256", "name": "tableNumber", "type": "uint256" },
      { "indexed": false, "internalType": "string", "name": "customerName", "type": "string" },
      { "indexed": false, "internalType": "string", "name": "mobileNumber", "type": "string" },
      { "indexed": false, "internalType": "uint256", "name": "numberOfPeople", "type": "uint256" },
      { "indexed": false, "internalType": "string", "name": "bookingTime", "type": "string" },
      { "indexed": false, "internalType": "address", "name": "bookedBy", "type": "address" }
    ],
    "name": "TableBooked",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      { "indexed": true, "internalType": "uint256", "name": "tableNumber", "type": "uint256" },
      { "indexed": false, "internalType": "string", "name": "customerName", "type": "string" },
      { "indexed": false, "internalType": "address", "name": "cancelledBy", "type": "address" }
    ],
    "name": "TableCancelled",
    "type": "event"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "_tableNumber", "type": "uint256" }
    ],
    "name": "getTableStatus",
    "outputs": [
      { "internalType": "string", "name": "", "type": "string" }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "getTotalTables",
    "outputs": [
      { "internalType": "uint256", "name": "", "type": "uint256" }
    ],
    "stateMutability": "pure",
    "type": "function"
  },
  {
    "inputs": [
      { "internalType": "uint256", "name": "_tableNumber", "type": "uint256" }
    ],
    "name": "isTableAvailable",
    "outputs": [
      { "internalType": "bool", "name": "", "type": "bool" }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "owner",
    "outputs": [
      { "internalType": "address", "name": "", "type": "address" }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "TOTAL_TABLES",
    "outputs": [
      { "internalType": "uint256", "name": "", "type": "uint256" }
    ],
    "stateMutability": "view",
    "type": "function"
  }
];
