# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
## Conexão com o backend

Copie `.env.example` para `.env` e ajuste `VITE_API_BASE_URL` para o endereço do backend Express.
O build de produção usa `.env.production`, com a URL pública do backend. No Render, uma variável
`VITE_API_BASE_URL` definida no **Static Site** pode substituir esse valor; qualquer alteração exige
um novo deploy para que o Vite inclua o endereço no build. O cadastro e as sugestões usam o backend.

## Publicações compartilhadas no Feed

Publicações enviadas para **Amigos** são armazenadas no backend e ficam visíveis ao autor e às
amizades aceitas. O card permite incluir texto, fotos, vídeos MP4/WebM/MOV e músicas compatíveis;
cada arquivo pode ter até 10 MB. O backend salva os anexos no TiDB e inicializa as tabelas ao iniciar.
Para publicar a funcionalidade, faça deploy do frontend e do backend.
