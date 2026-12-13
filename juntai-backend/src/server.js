const express = require('express');
const cors = require('cors');
const db = require('./db');

const app = express();
app.use(cors());
app.use(express.json());
app.use('/api', require('./routes/userRoutes'));

app.get('/api/health', async (req, res) => {
    try {
        await db.query('SELECT 1');
        res.status(200).json({ status: 'ok' });
    } catch {
        res.status(503).json({ status: 'unavailable' });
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