# RoteirizAI

> **SaaS de planeamento de viagens com Inteligência Artificial.** Cria roteiros personalizados integrando voos, hospedagem, gastronomia e informações práticas — só com dados reais das APIs, sem modo demo nem dados fictícios.

[![Node.js](https://img.shields.io/badge/Node.js-18+-339933.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB.svg)](https://reactjs.org/)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](https://opensource.org/licenses/ISC)

---

## Funcionalidades

| Funcionalidade | Descrição |
|---|---|
| **Busca inteligente** | Planeamento com base em origem, destino, datas de início/fim e número de pessoas |
| **Hospedagem real** | Hotéis reais via SerpApi (engine Google Hotels): nome, preço/noite e total da estadia, avaliação/comentários e link quando o Google os devolve. Sem chave, secção a `null` com aviso honesto — nunca hotéis inventados |
| **Voos reais** | Preços reais de voos via Travelpayouts/Aviasales (cache de pesquisas recentes, últimas 48h), por adulto em económica, com link de reserva para confirmar o total |
| **Gastronomia & atrações** | Recomendações geradas por IA com base no destino |
| **Informações práticas** | Clima, moeda e dicas geradas por IA |
| **Roteiro gerado por IA** | Itinerário dia a dia via Groq (Llama 3.3 70B) ou OpenAI |
| **Mapa interativo** | Visualização do destino com Leaflet + OpenStreetMap (geocodificação Nominatim) |
| **Erros honestos** | Sem chaves de API, a resposta é um erro claro a dizer o que falta — nunca dados inventados |

---

## Tecnologias

### Frontend

| Tecnologia | Uso |
|---|---|
| React 19 (Vite 6) | Interface do utilizador |
| Tailwind CSS v4 | Design system |
| Lucide React | Ícones |
| Framer Motion | Animações |
| Leaflet + React-Leaflet | Mapa interativo |
| Axios | Integração com a API |

### Backend

| Tecnologia | Uso |
|---|---|
| Node.js + Express | API REST |
| Groq API (Llama 3.3 70B) ou OpenAI | Geração de roteiros por IA |
| Travelpayouts Data API (Aviasales) | Preços reais de voos (cache) + link de reserva |
| SerpApi (Google Hotels) | Hospedagem real: preços por noite/total, avaliação e link |
| Nominatim/OpenStreetMap | Geocodificação |

---

## Instalação

### Pré-requisitos

- Node.js 18+
- npm
- **Chave de IA obrigatória** para gerar roteiros: Groq **ou** OpenAI
- **Token Travelpayouts** para voos reais. Sem ele, o roteiro é gerado na mesma, mas os voos vêm a `null` com um aviso explícito em `warnings` — não são mostrados dados fictícios.
- **Chave SerpApi** (`HOTELS_API_KEY`) para hospedagem real (Google Hotels). Sem ela, a hospedagem vem a `null` com aviso explícito. Conta gratuita sem cartão — ver [Hotéis reais (SerpApi)](#hotéis-reais-serpapi--google-hotels) abaixo.

### Passo a passo

```bash
# 1. Clone
git clone https://github.com/mannowell/RoteirizAI.git
cd RoteirizAI

# 2. Backend
npm install
cp .env.example .env    # Configure as suas chaves de API
npm start               # http://localhost:5000

# 3. Frontend (noutro terminal)
cd frontend
npm install
npm run dev             # http://localhost:5173
```

### Variáveis de ambiente (.env)

```env
# Servidor
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173,http://127.0.0.1:5173

# IA — Groq (preferido) OU OpenAI; uma das duas é obrigatória
# Groq: https://console.groq.com/keys
GROQ_API_KEY=
# OpenAI (alternativa): https://platform.openai.com/api-keys
# OPENAI_API_KEY=

# Travelpayouts (Aviasales Data API) — voos reais de cache
# Token em https://www.travelpayouts.com/ (Perfil > API token)
TRAVELPAYOUTS_TOKEN=
# TRAVELPAYOUTS_MARKER=   # opcional: marker de afiliado nos links de reserva

# Hotéis reais — SerpApi (Google Hotels), conta gratuita sem cartão
# Registo: https://serpapi.com/users/sign_up · Chave: https://serpapi.com/manage-api-key
HOTELS_API_KEY=
```

> **Nota:** o frontend liga por omissão a `http://localhost:5000`. Para outra porta/host, defina `VITE_API_URL` em `frontend/.env.local` (ver `frontend/.env.example`).

### Testes

```bash
npm test   # testes do backend (node --test, sem rede)
```

---

## Hotéis reais (SerpApi / Google Hotels)

A antiga API de hotéis da Travelpayouts (Hotellook) foi encerrada a 20/10/2025. A hospedagem passou a vir da **SerpApi**, engine `google_hotels`: dados reais do Google Hotels para o destino, datas e número de adultos pedidos (máx. 6 adultos por consulta), em EUR. Só são mostrados campos que a API devolve (nome, preço/noite, total da estadia, avaliação, nº de comentários, classe, comodidades, imagem e link); anúncios pagos da resposta nunca são mapeados e nada é inventado. Sem chave, `accommodations` vem a `null` com o motivo em `warnings`.

### Como criar a conta gratuita e obter a chave (5 minutos, sem cartão)

1. Registe-se em <https://serpapi.com/users/sign_up> (email + palavra-passe, ou conta Google/GitHub) e confirme o email.
2. Abra <https://serpapi.com/manage-api-key> e copie a **API Key** da sua conta.
3. Cole-a no `.env` do backend: `HOTELS_API_KEY=<a sua chave>` (o nome `SERPAPI_API_KEY` também é aceite). Nunca faça commit da chave.
4. Reinicie o backend. Cada plano gerado consome **1 pesquisa** da quota.

### Limites do plano Free e porquê esta escolha

- **Free: 250 pesquisas/mês, até 50/hora**, sem cartão; só pesquisas com sucesso contam (cache/erros não contam). Para um portfólio/demo chega; acima disso, o plano seguinte é pago (Starter, a partir de US$ 25/mês por 1.000 pesquisas — confirme em <https://serpapi.com/pricing>).
- Alternativas avaliadas em 12/12/2026 e rejeitadas: **LiteAPI/Nuitee** só é gratuita em sandbox (dados de teste, não reais — apresentá-los como reais seria fingimento) e a produção exige cartão + carteira financiada; **Booking.com Demand API** e **Expedia Rapid** exigem contrato/aprovação de parceiro; as APIs de hotéis da **RapidAPI** têm tiers gratuitos de apenas ~10–20 pedidos/mês. A SerpApi foi a única opção com dados reais, registo self-service e quota gratuita renovável utilizável.

---

## Deploy gratuito (Render)

O ficheiro [`render.yaml`](render.yaml) na raiz é um Blueprint do Render que cria os dois serviços no plano gratuito: backend (`roteirizai-api`, web service Node) e frontend (`roteirizai-web`, site estático). Não é preciso cartão para começar.

### Passos exatos

1. Crie conta em <https://render.com> (pode entrar com o GitHub) e autorize o acesso a este repositório.
2. No dashboard: **New → Blueprint**, escolha o repositório `RoteirizAI` e a branch a publicar. O Render lê o `render.yaml` e mostra os dois serviços.
3. Preencha as variáveis pedidas (`sync: false` — ficam só no Render, nunca no git):
   - `roteirizai-api`: `GROQ_API_KEY` (ou `OPENAI_API_KEY`), `TRAVELPAYOUTS_TOKEN`, `TRAVELPAYOUTS_MARKER` (opcional), `HOTELS_API_KEY` e `CORS_ORIGIN` (preencha no passo 5).
   - `roteirizai-web`: `VITE_API_URL` (preencha no passo 5).
4. Clique **Apply/Deploy** e espere os dois serviços ficarem *live*. Anote os URLs reais (normalmente `https://roteirizai-api.onrender.com` e `https://roteirizai-web.onrender.com`; se o nome estiver ocupado, o Render acrescenta um sufixo).
5. Ligue os dois serviços (há uma dependência circular, resolve-se assim):
   - Em `roteirizai-web` → **Environment**, defina `VITE_API_URL=https://roteirizai-api.onrender.com` (URL real do backend, sem barra final) e faça **Manual Deploy → Deploy latest commit** — o Vite embute a variável no build, por isso mudar a variável sem novo deploy não tem efeito.
   - Em `roteirizai-api` → **Environment**, defina `CORS_ORIGIN=https://roteirizai-web.onrender.com` (URL real do frontend, sem barra final) e guarde — o Render reinicia o serviço.
6. Abra o URL do frontend e gere um roteiro. Verifique o backend em `https://roteirizai-api.onrender.com/api/health`.

### Variáveis de ambiente (deploy)

| Variável | Serviço | Obrigatória | Para quê |
|---|---|---|---|
| `GROQ_API_KEY` ou `OPENAI_API_KEY` | backend | Sim (uma das duas) | Gerar o roteiro por IA |
| `TRAVELPAYOUTS_TOKEN` | backend | Para voos | Preços reais de voos (Aviasales) |
| `TRAVELPAYOUTS_MARKER` | backend | Não | Marker de afiliado nos links de voos |
| `HOTELS_API_KEY` | backend | Para hotéis | Hospedagem real (SerpApi/Google Hotels) |
| `CORS_ORIGIN` | backend | Sim | Origem do frontend publicado |
| `VITE_API_URL` | frontend (build) | Sim | URL público do backend |
| `PORT` | backend | — | Definida automaticamente pelo Render; não definir |

### Limites do plano gratuito do Render (verificados em 12/12/2026)

- O web service gratuito **adormece após 15 minutos sem tráfego**; o primeiro pedido a seguir demora cerca de **1 minuto** a acordar (o frontend mostra o carregamento). O site estático não adormece.
- **750 horas de instância/mês** por workspace, 512 MB de RAM, 5 GB de largura de banda/mês e 500 minutos de build/mês. Chega para demo/portfólio; para uso contínuo, o plano Starter pago remove o adormecimento.
- Alternativa equivalente: frontend na Vercel (Root Directory `frontend`, variável `VITE_API_URL`) + backend no Render como acima, com `CORS_ORIGIN` a apontar para o domínio da Vercel.

---

## Estrutura do projeto

```
RoteirizAI/
├── index.js                    # Ponto de entrada do backend (Express)
├── controllers/
│   └── travelController.js     # Validação do pedido + handler do plano
├── routes/
│   └── travelRoutes.js         # Rotas (com rate-limit)
├── middleware/
│   └── rateLimit.js            # Rate-limit por IP
├── services/
│   ├── itineraryService.js     # Orquestrador: geocoding + IA + voos + hotéis
│   ├── openaiService.js        # IA via Groq ou OpenAI (sem fallback fictício)
│   ├── travelpayoutsService.js # Voos reais via Travelpayouts/Aviasales
│   ├── hotelsService.js        # Hotéis reais via SerpApi/Google Hotels
│   └── errors.js               # Erros tipados da API
├── tests/                      # Testes automatizados do backend
├── frontend/                   # Aplicação React (Vite)
│   ├── src/
│   │   ├── App.jsx             # Componente principal
│   │   ├── index.css           # Tailwind + estilos globais
│   │   └── components/
│   │       └── MapComponent.jsx
│   └── index.html
├── .env.example
├── render.yaml                 # Blueprint de deploy gratuito (Render)
└── package.json
```

---

## API

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/` | Estado da API |
| GET | `/api/health` | Health check |
| POST | `/api/travel/plan` | Gerar roteiro de viagem |

### Exemplo de pedido

```bash
curl -X POST http://localhost:5000/api/travel/plan \
  -H "Content-Type: application/json" \
  -d '{
    "origin": "Lisboa",
    "destination": "Porto",
    "startDate": "2027-03-15",
    "endDate": "2027-03-18",
    "people": 2
  }'
```

### Resposta (sucesso)

```json
{
  "summary": "Roteiro: Lisboa → Porto",
  "coordinates": { "lat": 41.1579, "lon": -8.6291, "displayName": "..." },
  "accommodations": [
    { "name": "Hotel Exemplo", "type": "hotel",
      "pricePerNight": { "amount": 80, "currency": "EUR" },
      "totalPrice": { "amount": 240, "currency": "EUR" }, "nights": 3,
      "rating": 4.5, "reviews": 1234, "hotelClass": 4,
      "amenities": ["Wi-Fi gratuito"], "image": "https://...",
      "link": "https://www.google.com/travel/hotels/...",
      "source": "Google Hotels via SerpApi" }
  ],
  "hotelsPriceNote": "Preços de hospedagem do Google Hotels via SerpApi...",
  "transports": [
    { "type": "Avião", "originAirport": "LIS", "destinationAirport": "OPO",
      "airline": "TP", "flightNumber": "1924",
      "departureAt": "2027-03-15T08:00:00+00:00",
      "returnAt": "2027-03-18T19:30:00+00:00",
      "stops": 0, "duration": "1h 5m",
      "price": { "total": 42, "currency": "EUR", "perAdult": true, "cabin": "economy" },
      "foundAt": null, "expiresAt": null,
      "bookingLink": "https://www.aviasales.com/search/LIS1503OPO18032" }
  ],
  "flightsPriceNote": "Preços de voos da Travelpayouts/Aviasales: reais, mas de cache...", 
  "practicalInfo": { "weather": "...", "currency": "...", "tips": "..." },
  "itinerary": [{ "day": 1, "activity": "..." }],
  "recommendations": { "restaurants": ["..."], "attractions": ["..."] },
  "warnings": []
}
```

`transports` vem a `null` (com o motivo em `warnings`) quando o token Travelpayouts falta ou a consulta falha; vem como lista vazia quando a cache da Aviasales não tem preços para a rota/datas. `accommodations` vem a `null` (com o motivo em `warnings`) quando a chave SerpApi falta ou a consulta falha; vem como lista vazia quando o Google Hotels não devolve hospedagem com preço para o destino/datas. `hotelsPriceNote` explica a origem dos preços de hospedagem. Os preços de voos são por adulto em económica; `flightsPriceNote` explica a frescura da cache e cada voo traz `bookingLink` para confirmar o total real.

### Resposta (erro)

Sem chave de IA, o endpoint responde `503` com um erro claro — sem roteiro inventado:

```json
{
  "error": "Chave de IA em falta: defina GROQ_API_KEY (ou OPENAI_API_KEY) no ficheiro .env do backend. Sem chave não é gerado nenhum roteiro.",
  "code": "MISSING_AI_KEY"
}
```

---

## Licença

Distribuído sob licença **ISC**.

---

## Autor

**Wellison Oliveira (Mannowell)**

- [GitHub](https://github.com/mannowell)
- [LinkedIn](https://linkedin.com/in/wellison-nascimento-79ba6b65/)
- [Email](mailto:manofama@gmail.com)
- [Portfólio](https://mannowell.github.io/)

---

> **Projeto de portfólio** — demonstração de habilidades em desenvolvimento fullstack, integração com IA e criação de SaaS.
