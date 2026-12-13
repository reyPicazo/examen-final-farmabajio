const TOTAL = 50000;
const sucursales = ["AGS-01", "ZAC-01", "JAL-01"];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

let lote = [];

for (let i = 1; i <= TOTAL; i++) {
  lote.push({
    folio: "VTA-" + String(i).padStart(6, "0"),
    sucursal: pick(sucursales),
    fecha: new Date(Date.now() - Math.floor(Math.random() * 365) * 86400000),
    cliente: "Cliente " + (Math.floor(Math.random() * 5000) + 1),
    total: Math.round((Math.random() * 2000 + 50) * 100) / 100
  });

  if (lote.length === 1000) {
    db.ventas.insertMany(lote, { ordered: false });
    print("Insertadas: " + i);
    lote = [];
  }
}

if (lote.length > 0) {
  db.ventas.insertMany(lote, { ordered: false });
}

print("Total en ventas: " + db.ventas.countDocuments());
