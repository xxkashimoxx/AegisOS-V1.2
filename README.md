# AegisOS

Cockpit de tráfego pago: aprender, simular e operar campanhas com decisão humana.

A ideia original, desde a V1.2: automação de tráfego pago em que a presença de um humano só é necessária para alimentar e gerir os resultados, bem como a leitura dos dados.

## Cliente inicial

GM Estética Avançada — Dra. Goreti Magalhães, Tijuca, Rio de Janeiro.
Objetivo: conversas no WhatsApp para agendamento de avaliação.

Primeira campanha em pré-voo: `GM_META_WhatsApp_FestasToxina_Tijuca_Teste01`
(toxina botulínica e hidratação profunda, ângulo "Ainda dá tempo antes das festas?",
R$ 30/dia, teto de R$ 210, revisão em 3 dias ou R$ 90 gastos).

## O que tem aqui

- `index.html` — cockpit em página única, sem build: interruptor
  Simulação × Operação real · Meta, simulador de funil ao vivo, plano de
  lançamento copiável, pré-voo e leitura diária com métricas calculadas
  (CTR, CPC, custo por conversa e por agendamento) e sugestão de decisão.
- Dados desta versão pública ficam só no navegador (`localStorage`).

## Limites honestos

Esta versão **não** está conectada ao Meta Ads ou Google Ads, não publica
campanhas e não gasta nada. Lançamento real exige conta autorizada, criativo
aprovado pela Dra. Goreti e confirmação final do teto de gasto. O sistema
sugere decisões; quem decide é o humano. Nada de regra automática mexendo
em orçamento ou status sozinha.

Predecessor: GM Tráfego — Copiloto (gm-trafego-copiloto.vercel.app).

## Rodar local

```bash
python3 -m http.server 4173
# http://localhost:4173
```
