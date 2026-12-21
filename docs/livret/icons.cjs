const path = require('path');
const R = require(path.resolve('node_modules/react'));
const S = require(path.resolve('node_modules/react-dom/server'));
const L = require(path.resolve('node_modules/lucide-react'));
const names = ['Smartphone','Wifi','WifiOff','UserPlus','Store','Package','Boxes','Wallet','ShoppingCart','Receipt','Users','HandCoins','LineChart','FileSpreadsheet','UserCog','CreditCard','CheckCircle2','AlertTriangle','Lightbulb','HelpCircle','Mail','Printer','MessageCircle','ScanBarcode','Lock','Calendar','Sun','Moon','Coins','TrendingUp','ShieldCheck','Truck','KeyRound','Home'];
const out = {};
for (const n of names) { if (!L[n]) { console.error('manque', n); continue; } out[n] = S.renderToStaticMarkup(R.createElement(L[n], { size: 28, strokeWidth: 2 })); }
require('fs').writeFileSync(process.argv[2], JSON.stringify(out));
console.log(Object.keys(out).length);
