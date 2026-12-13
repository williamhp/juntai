const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

app.get('/api/usuarios', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM users');
        res.json(rows);
    } catch (error) {
        res.status(500).json({ erro: error.message });
    }
});

async function startServer() {
    try {
        await db.query('SELECT 1');
        console.log('✅ Conectado ao TiDB.');

        const port = process.env.PORT || 3000;
        app.listen(port, () => {
            console.log(`🚀 Servidor rodando na porta ${port}`);
        });
    } catch (error) {
        console.error('❌ Não foi possível conectar ao TiDB:', error.message);
        await db.end();
        process.exitCode = 1;
    }
}

startServer();