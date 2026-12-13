# Examen final — Ingeniería de Datos I (FarmaBajío)

Prácticas de MongoDB con Docker: recetas, réplica y sharding.

## Archivos

- `seed_10000recetas.js` — genera 10,000 recetas de prueba.
- `seed_50000ventas.js` — genera 50,000 ventas de prueba.
- `README.md` — este archivo.

## Requisitos

- Docker instalado y funcionando.
- No hace falta instalar MongoDB ni `mongosh` en la computadora: todo se ejecuta dentro de los contenedores con `docker exec`.

> Los comandos no usan `-p`, así que no se abren puertos al host. Todo se hace entrando al contenedor.

---

## 1. MongoDB básico: recetas

### Levantar el contenedor

```bash
docker run -d --name mongo-farmabajio mongo:7
```

Comprobar que está arriba:

```bash
docker ps
```

### Entrar a mongosh

```bash
docker exec -it mongo-farmabajio mongosh
```

### Crear la base y la colección con validación

```javascript
use farmabajio
```

<details>
<summary>Ver validador completo (clic para abrir)</summary>

```javascript
db.createCollection("recetas", {
  validator: {
    $jsonSchema: {
      bsonType: "object",
      required: ["folio", "fecha", "sucursal", "paciente", "medico", "medicamentos"],
      properties: {
        folio: { bsonType: "string" },
        fecha: { bsonType: "date" },
        sucursal: {
          bsonType: "object",
          required: ["id", "nombre"],
          properties: {
            id: { bsonType: "string" },
            nombre: { bsonType: "string" }
          }
        },
        paciente: {
          bsonType: "object",
          required: ["id", "nombre"],
          properties: {
            id: { bsonType: "string" },
            nombre: { bsonType: "string" }
          }
        },
        medico: {
          bsonType: "object",
          required: ["id", "nombre"],
          properties: {
            id: { bsonType: "string" },
            nombre: { bsonType: "string" }
          }
        },
        diagnostico: { bsonType: "string" },
        medicamentos: {
          bsonType: "array",
          minItems: 1,
          items: {
            bsonType: "object",
            required: ["medicamento_id", "nombre", "dosis"],
            properties: {
              medicamento_id: { bsonType: "string" },
              nombre: { bsonType: "string" },
              dosis: { bsonType: "string" },
              cantidad: { bsonType: "int" }
            }
          }
        }
      }
    }
  },
  validationLevel: "strict",
  validationAction: "error"
})
```

</details>

Si la colección ya existía, bórrala antes con `db.recetas.drop()`.

### Probar que rechaza recetas incompletas

Receta sin paciente (debe fallar):

```javascript
db.recetas.insertOne({
  folio: "REC-0001",
  fecha: new Date(),
  sucursal: { id: "AGS-01", nombre: "Aguascalientes Centro" },
  medico: { id: "MED-012", nombre: "Dr. Juan Pérez" },
  medicamentos: [
    { medicamento_id: "AMOX-500", nombre: "Amoxicilina 500 mg", dosis: "1 tableta cada 8 horas" }
  ]
})
```

Receta sin medicamentos (debe fallar):

```javascript
db.recetas.insertOne({
  folio: "REC-0002",
  fecha: new Date(),
  sucursal: { id: "AGS-01", nombre: "Aguascalientes Centro" },
  paciente: { id: "PAC-00045", nombre: "María López" },
  medico: { id: "MED-012", nombre: "Dr. Juan Pérez" },
  medicamentos: []
})
```

Las dos deben responder `MongoServerError: Document failed validation`.

### Cargar 10,000 recetas

Desde la carpeta del proyecto:

```bash
docker cp seed_10000recetas.js mongo-farmabajio:/tmp/seed_10000recetas.js
docker exec -it mongo-farmabajio mongosh farmabajio /tmp/seed_10000recetas.js
```

Al final debe imprimir `Total en la colección: 10000` (o 10001 si dejaste la receta de prueba).

### Crear el índice por paciente

```javascript
use farmabajio
db.recetas.createIndex({ "paciente.id": 1 }, { name: "idx_paciente_id" })
```

Comparar antes y después:

```javascript
db.recetas.find({ "paciente.id": "PAC-0500" }).explain("executionStats")
```

- Antes del índice: `COLLSCAN` y `totalDocsExamined` de ~10,000.
- Después: `IXSCAN` y solo examina los documentos de ese paciente.

---

## 2. Replica set de 3 nodos

### Crear la red y los contenedores

```bash
docker network create farma-net
```

```bash
docker run -d --name mongo1 --network farma-net mongo:7 --replSet rs0 --bind_ip_all
docker run -d --name mongo2 --network farma-net mongo:7 --replSet rs0 --bind_ip_all
docker run -d --name mongo3 --network farma-net mongo:7 --replSet rs0 --bind_ip_all
```

### Iniciar el replica set

```bash
docker exec -it mongo1 mongosh
```

```javascript
rs.initiate({
  _id: "rs0",
  members: [
    { _id: 0, host: "mongo1:27017" },
    { _id: 1, host: "mongo2:27017" },
    { _id: 2, host: "mongo3:27017" }
  ]
})
```

Ver el estado:

```javascript
rs.status().members.forEach(m => print(m.name + "  ->  " + m.stateStr))
```

Debe haber un `PRIMARY` y dos `SECONDARY`.

### Probar la replicación

En el primario:

```javascript
use farmabajio
db.recetas.insertMany([
  { folio: "REC-1001", paciente: { id: "PAC-0001", nombre: "María López" }, medicamentos: [{ medicamento_id: "AMOX-500", nombre: "Amoxicilina 500 mg", dosis: "1 tableta cada 8 horas" }] },
  { folio: "REC-1002", paciente: { id: "PAC-0002", nombre: "José Ramírez" }, medicamentos: [{ medicamento_id: "OMEP-20", nombre: "Omeprazol 20 mg", dosis: "1 cápsula al día" }] }
], { writeConcern: { w: "majority" } })
```

En un secundario:

```bash
docker exec -it mongo2 mongosh
```

```javascript
use farmabajio
db.getMongo().setReadPref("secondary")
db.recetas.countDocuments()
```

Debe devolver la misma cantidad. Un secundario no acepta escrituras: si intentas insertar, responde `not primary`.

### Apagar el primario y ver el failover

```bash
docker stop mongo1
```

En otro nodo:

```javascript
rs.status().members.forEach(m => print(m.name + "  ->  " + m.stateStr))
```

Otro nodo toma el rol de `PRIMARY`. Para volver a encenderlo:

```bash
docker start mongo1
```

Al reiniciarse vuelve como `SECONDARY`, porque ya existe un primario elegido.

---

## 3. Sharding: 2 shards + config server + mongos

### Crear la red y el servidor de configuración

```bash
docker network create shard-net
```

```bash
docker run -d --name cfg1 --network shard-net mongo:7 --configsvr --replSet cfgRS --bind_ip_all --port 27017
```

```bash
docker exec -it cfg1 mongosh --port 27017
```

```javascript
rs.initiate({
  _id: "cfgRS",
  configsvr: true,
  members: [{ _id: 0, host: "cfg1:27017" }]
})
```

### Crear los dos shards

```bash
docker run -d --name shard1 --network shard-net mongo:7 --shardsvr --replSet shard1RS --bind_ip_all --port 27017
docker run -d --name shard2 --network shard-net mongo:7 --shardsvr --replSet shard2RS --bind_ip_all --port 27017
```

```bash
docker exec -it shard1 mongosh --port 27017
```

```javascript
rs.initiate({ _id: "shard1RS", members: [{ _id: 0, host: "shard1:27017" }] })
```

```bash
docker exec -it shard2 mongosh --port 27017
```

```javascript
rs.initiate({ _id: "shard2RS", members: [{ _id: 0, host: "shard2:27017" }] })
```

### Crear el mongos

```bash
docker run -d --name mongos --network shard-net mongo:7 mongos --configdb cfgRS/cfg1:27017 --bind_ip_all --port 27017
```

### Agregar los shards al clúster

```bash
docker exec -it mongos mongosh --port 27017
```

```javascript
sh.addShard("shard1RS/shard1:27017")
sh.addShard("shard2RS/shard2:27017")
sh.status()
```

`sh.status()` debe mostrar los dos shards.

### Crear la colección de ventas repartida

```javascript
sh.enableSharding("farmabajio")
db.ventas.drop()
sh.shardCollection(
  "farmabajio.ventas",
  { folio: "hashed" },
  false,
  { numInitialChunks: 6 }
)
```

### Cargar 50,000 ventas

Desde la carpeta del proyecto:

```bash
docker cp seed_50000ventas.js mongos:/tmp/seed_50000ventas.js
docker exec -it mongos mongosh farmabajio /tmp/seed_50000ventas.js
```

### Ver cuántas ventas quedaron en cada shard

```javascript
use farmabajio
db.ventas.countDocuments()
db.ventas.getShardDistribution()
```

Debe haber documentos en los dos shards y la suma debe ser 50,000.

### Comparar una búsqueda por folio y por sucursal

```javascript
db.ventas.find({ folio: "VTA-000123" }).explain("executionStats")
db.ventas.find({ sucursal: "AGS-01" }).explain("executionStats")
```

- Por `folio` (shard key): `SINGLE_SHARD`, 1 shard.
- Por `sucursal` (no es shard key): `SHARD_MERGE`, 2 shards.

---