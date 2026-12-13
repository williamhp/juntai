// server.js
const express = require('express');
const cors = require('cors');
const db = require('./juntai-backend/src/db'); // Importa a conexão que criamos

const app = express();
app.use(cors());
app.use(express.json()); // Permite receber JSON no corpo da requisição

// Rota de teste para ver se está tudo funcionando
app.get('/api/usuarios', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM users'); // Query SQL
        res.json(rows);
    } catch (error) {
        res.status(500).json({ erro: error.message });
    }
});

app.listen(process.env.PORT || 3000, () => {
    console.log(`🚀 Servidor rodando na porta ${process.env.PORT || 3000}`);
});