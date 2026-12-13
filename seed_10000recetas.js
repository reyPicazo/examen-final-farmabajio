const TOTAL = 10000;
const N_PACIENTES = 1000;

const sucursales = [
  { id: "AGS-01", nombre: "Aguascalientes Centro" },
  { id: "ZAC-01", nombre: "Zacatecas Centro" },
  { id: "JAL-01", nombre: "Jalisco Guadalajara" }
];

const medicos = [
  { id: "MED-001", nombre: "Dr. Juan Pérez" },
  { id: "MED-002", nombre: "Dra. Ana Torres" },
  { id: "MED-003", nombre: "Dr. Luis Ramírez" },
  { id: "MED-004", nombre: "Dra. Sofía Herrera" },
  { id: "MED-005", nombre: "Dr. Carlos Méndez" }
];

const catalogo = [
  { medicamento_id: "AMOX-500", nombre: "Amoxicilina 500 mg", dosis: "1 tableta cada 8 horas por 7 días", cantidad: 21 },
  { medicamento_id: "PARA-500", nombre: "Paracetamol 500 mg", dosis: "1 tableta cada 6 horas si hay dolor", cantidad: 12 },
  { medicamento_id: "IBU-400", nombre: "Ibuprofeno 400 mg", dosis: "1 tableta cada 8 horas por 5 días", cantidad: 15 },
  { medicamento_id: "LORA-10", nombre: "Loratadina 10 mg", dosis: "1 tableta al día por 10 días", cantidad: 10 },
  { medicamento_id: "OMEP-20", nombre: "Omeprazol 20 mg", dosis: "1 cápsula al día en ayunas", cantidad: 30 }
];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function pacienteId(n) {
  return "PAC-" + String(n).padStart(4, "0");
}

let lote = [];

for (let i = 1; i <= TOTAL; i++) {
  const numPac = Math.floor(Math.random() * N_PACIENTES) + 1;
  const numMeds = Math.floor(Math.random() * 3) + 1; // 1 a 3 medicamentos
  const meds = [];
  const usados = new Set();

  while (meds.length < numMeds) {
    const m = pick(catalogo);
    if (!usados.has(m.medicamento_id)) {
      usados.add(m.medicamento_id);
      meds.push({
        medicamento_id: m.medicamento_id,
        nombre: m.nombre,
        dosis: m.dosis,
        cantidad: NumberInt(m.cantidad)
      });
    }
  }

  lote.push({
    folio: "REC-" + String(i).padStart(6, "0"),
    fecha: new Date(Date.now() - Math.floor(Math.random() * 365) * 86400000),
    sucursal: pick(sucursales),
    paciente: { id: pacienteId(numPac), nombre: "Paciente " + numPac },
    medico: pick(medicos),
    diagnostico: "Diagnóstico de prueba",
    medicamentos: meds
  });

  if (lote.length === 1000) {
    db.recetas.insertMany(lote, { ordered: false });
    print("Insertados: " + i);
    lote = [];
  }
}

if (lote.length > 0) {
  db.recetas.insertMany(lote, { ordered: false });
}

print("Total en la colección: " + db.recetas.countDocuments());
