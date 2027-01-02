#!/usr/bin/env bash
# Corre el esquema y las pruebas de permisos contra un Postgres vacío.
# Uso: PGURL=postgres://... ./supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")"
PSQL=(psql "$PGURL" -v ON_ERROR_STOP=1 -q -t -o /dev/null)
"${PSQL[@]}" -f auth_stub.sql
"${PSQL[@]}" -f ../schema.sql
"${PSQL[@]}" -f ../stock.sql  # correrlos encima no rompe nada
"${PSQL[@]}" -f ../alta.sql
"${PSQL[@]}" -f ../pagos.sql
"${PSQL[@]}" -f ../costos.sql
"${PSQL[@]}" -f ../pago-mes.sql
"${PSQL[@]}" -f ../registro.sql
"${PSQL[@]}" -f ../fiado.sql
"${PSQL[@]}" -f ../turnos.sql
"${PSQL[@]}" -f ../notas.sql
"${PSQL[@]}" -f ../reservas.sql
"${PSQL[@]}" -f ../cobro-pais.sql
"${PSQL[@]}" -f ../peluqueria.sql
"${PSQL[@]}" -f ../peluqueria.sql  # dos veces: se puede correr las veces que quieras
"${PSQL[@]}" -f ../apariencia.sql
"${PSQL[@]}" -f ../apariencia.sql
"${PSQL[@]}" -f ../precio-peluqueria.sql
"${PSQL[@]}" -f ../precio-peluqueria.sql
"${PSQL[@]}" -f rls_test.sql
"${PSQL[@]}" -f costos_test.sql
"${PSQL[@]}" -f pago_mes_test.sql
"${PSQL[@]}" -f fiado_test.sql
"${PSQL[@]}" -f turnos_test.sql
"${PSQL[@]}" -f notas_test.sql
"${PSQL[@]}" -f reservas_test.sql
"${PSQL[@]}" -f pais_test.sql
"${PSQL[@]}" -f cobro_pais_test.sql
"${PSQL[@]}" -f ../clientes.sql
"${PSQL[@]}" -f ../clientes.sql
"${PSQL[@]}" -f peluqueria_test.sql
"${PSQL[@]}" -f clientes_test.sql
"${PSQL[@]}" -f apariencia_test.sql
"${PSQL[@]}" -f precio_peluqueria_test.sql
"${PSQL[@]}" -f ../planes-kovo.sql
"${PSQL[@]}" -f ../planes-kovo.sql
"${PSQL[@]}" -f planes_test.sql
"${PSQL[@]}" -f ../reservas.sql  # correr reservas.sql encima no da error
"${PSQL[@]}" -f ../peluqueria.sql
