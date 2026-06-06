# Habitos Saudaveis

Aplicativo mobile/PWA completo para rastreamento diario de agua, exercicios e sono, com back-end REST e banco persistente em JSON.

## Funcionalidades

- Cadastro e login de usuario.
- Registro diario de consumo de agua, minutos de exercicio, tipo de atividade, horas de sono e humor.
- Metas configuraveis por usuario.
- Grafico de progresso dos ultimos 14 dias.
- Indicadores de medias e sequencia de dias com metas completas.
- Historico com exclusao de registros.
- PWA instalavel, responsivo para celular e desktop.

## Como rodar

```bash
npm start
```

Depois acesse:

```text
http://localhost:3000
```

Usuario demo:

```text
E-mail: demo@habitos.app
Senha: demo123
```

## Como rodar no celular

1. Inicie o servidor no computador:

```bash
npm start
```

2. Mantenha o computador e o celular na mesma rede Wi-Fi.

3. No celular, abra:

```text
http://SEU-IP-LOCAL:3000
```

Neste computador, o IP detectado foi:

```text
http://192.168.3.17:3000
```

Se o celular nao abrir o app, libere o Node.js ou a porta `3000` no Firewall do Windows.

Para instalar como app, abra o endereco no navegador do celular e use:

- Android/Chrome: menu de tres pontos > Adicionar a tela inicial.
- iPhone/Safari: compartilhar > Adicionar a Tela de Inicio.

## Deploy

O projeto esta pronto para deploy em qualquer provedor que rode Node.js ou Docker.

### Deploy Node

Comando de start:

```bash
node server.js
```

Variavel de ambiente recomendada:

```text
NODE_ENV=production
```

O servidor usa `process.env.PORT`, entao funciona com portas dinamicas de plataformas de deploy.

### Deploy Docker

Build local:

```bash
docker build -t healthy-habits-app .
```

Run local:

```bash
docker run -p 3000:3000 -v healthy-habits-data:/app/data healthy-habits-app
```

### Render

O arquivo `render.yaml` ja esta incluido. Em um deploy via GitHub, crie um Blueprint no Render apontando para este repositorio.

Importante: o Blueprint atual usa `plan: free`, sem disco persistente. No plano gratuito do Render, os dados gravados em arquivo podem ser perdidos quando o servico reinicia, fica inativo ou faz redeploy. Para producao com dados permanentes, use Render Postgres ou um disco persistente pago.

## Estrutura

```text
server.js          API REST e servidor de arquivos estaticos
database.js        camada de banco persistente em data/healthy-habits-db.json
public/index.html  interface mobile
public/styles.css  design responsivo
public/app.js      estado, chamadas API e graficos em canvas
```

## Endpoints

- `POST /api/users/register`
- `POST /api/users/login`
- `GET /api/me`
- `GET /api/entries`
- `POST /api/entries`
- `DELETE /api/entries/:date`
- `PUT /api/goals`
- `GET /api/summary?days=30`
- `GET /api/health`
