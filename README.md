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
| **Hospedagem** | Sem fonte real de momento (API Hotellook encerrada a 20/10/2025): secção a `null` com aviso honesto, nunca hotéis inventados |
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
| Nominatim/OpenStreetMap | Geocodificação |

---

## Instalação

### Pré-requisitos

- Node.js 18+
- npm
- **Chave de IA obrigatória** para gerar roteiros: Groq **ou** OpenAI
- **Token Travelpayouts** para voos reais. Sem ele, o roteiro é gerado na mesma, mas os voos vêm a `null` com um aviso explícito em `warnings` — não são mostrados dados fictícios. A hospedagem vem sempre a `null` com aviso enquanto não houver API de hotéis para parceiros Travelpayouts (Hotellook encerrada a 20/10/2025).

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
│   ├── itineraryService.js     # Orquestrador: geocoding + IA + Travelpayouts
│   ├── openaiService.js        # IA via Groq ou OpenAI (sem fallback fictício)
│   ├── travelpayoutsService.js # Voos reais via Travelpayouts/Aviasales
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
  "accommodations": null,
  "transports": [
    { "type": "Avião", "originAirport": "LIS", "destinationAirport": "OPO",
      "airline": "TP", "flightNumber": "1924",
      "departureAt": "2026-03-15T08:00:00+00:00",
      "returnAt": "2026-03-18T19:30:00+00:00",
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

`transports` vem a `null` (com o motivo em `warnings`) quando o token Travelpayouts falta ou a consulta falha; vem como lista vazia quando a cache da Aviasales não tem preços para a rota/datas. `accommodations` vem a `null` com aviso enquanto não houver API de hotéis (Hotellook encerrada a 20/10/2025). Os preços de voos são por adulto em económica; `flightsPriceNote` explica a frescura da cache e cada voo traz `bookingLink` para confirmar o total real.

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
