import axios from 'axios';

export const api = axios.create({
    baseURL: 'http://localhost:3000/api', // URL do seu backend Node.js
});