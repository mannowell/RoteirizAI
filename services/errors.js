'use strict';

// Erro de aplicação com código estável e estado HTTP associado.
// Usado para respostas honestas da API: sem chaves ou com falha a montante,
// o cliente recebe um erro claro em vez de dados fictícios.
class AppError extends Error {
  constructor(code, message, status = 500) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
  }
}

// Valores de exemplo do .env.example contam como "sem chave".
const isPlaceholder = (value) =>
  !value ||
  typeof value !== 'string' ||
  value.trim() === '' ||
  /^(SEU_|SUA_|gsk_X+|sk-X+|X{8,})/.test(value.trim());

const hasRealValue = (value) => !isPlaceholder(value);

module.exports = { AppError, hasRealValue };
