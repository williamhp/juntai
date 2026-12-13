# Juntai Backend

## Conectar ao TiDB Cloud

1. Copie `.env.example` para `.env` na pasta `juntai-backend`.
2. Preencha `DB_USER` e `DB_PASSWORD` com as credenciais do TiDB Cloud.
3. O Node.js usa suas raízes CA confiáveis por padrão. Se a validação do certificado falhar, baixe o certificado indicado pelo TiDB Cloud, salve-o localmente e informe o caminho em `DB_CA_PATH` no `.env`. Caminhos relativos são resolvidos a partir desta pasta.
4. Confirme que o usuário tem acesso ao banco `juntai_db`.
5. Inicie o backend:

```powershell
npm install
npm run dev
```

O servidor valida a conexão TLS com o TiDB antes de começar a escutar na porta `3000`. Não envie `.env` nem credenciais para o Git; mantenha o certificado CA local e protegido conforme a política do projeto.
