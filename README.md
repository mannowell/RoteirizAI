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
| **Hospedagem real** | Ofertas reais de hotéis via Amadeus Hotel Search (preço total e moeda da API) |
| **Voos reais** | Ofertas reais de voos via Amadeus Flight Offers, para o número de pessoas pedido |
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
| Amadeus API | Busca de voos e hotéis reais |
| Nominatim/OpenStreetMap | Geocodificação |

---

## Instalação

### Pré-requisitos

- Node.js 18+
- npm
- **Chave de IA obrigatória** para gerar roteiros: Groq **ou** OpenAI
- **Chaves Amadeus** para voos e hotéis reais. Sem elas, o roteiro é gerado na mesma, mas as secções de voos/hotéis vêm a `null` com um aviso explícito em `warnings` — não são mostrados dados fictícios.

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

# Amadeus Travel API (https://developers.amadeus.com/)
AMADEUS_CLIENT_ID=
AMADEUS_CLIENT_SECRET=
# AMADEUS_HOSTNAME=production   # omitir = ambiente de teste da Amadeus
```

> **Nota:** o frontend liga por omissão a `http://localhost:5000`. Para outra porta/host, defina `VITE_API_URL` em `frontend/.env.local` (ver `frontend/.env.example`).

### Testes

```bash
npm test   # testes do backend (node --test, sem rede)
```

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
│   ├── itineraryService.js     # Orquestrador: geocoding + IA + Amadeus
│   ├── openaiService.js        # IA via Groq ou OpenAI (sem fallback fictício)
│   ├── amadeusService.js       # Voos e hotéis reais via Amadeus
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
    "startDate": "2026-03-15",
    "endDate": "2026-03-18",
    "people": 2
  }'
```

### Resposta (sucesso)

```json
{
  "summary": "Roteiro: Lisboa → Porto",
  "coordinates": { "lat": 41.1579, "lon": -8.6291, "displayName": "..." },
  "accommodations": [
    { "name": "...", "price": { "total": "250.00", "currency": "EUR" },
      "checkInDate": "2026-03-15", "checkOutDate": "2026-03-18",
      "room": "...", "boardType": "ROOM_ONLY" }
  ],
  "transports": [
    { "type": "Avião", "price": { "total": "89.99", "currency": "EUR" },
      "duration": "1h 5m", "stops": 0, "segments": [ ... ] }
  ],
  "practicalInfo": { "weather": "...", "currency": "...", "tips": "..." },
  "itinerary": [{ "day": 1, "activity": "..." }],
  "recommendations": { "restaurants": ["..."], "attractions": ["..."] },
  "warnings": []
}
```

`accommodations`/`transports` vêm a `null` (com o motivo em `warnings`) quando as chaves Amadeus faltam ou a consulta falha; vêm como lista vazia quando a Amadeus não tem ofertas para a rota/datas.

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
