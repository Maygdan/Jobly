#!/bin/sh
set -eu

ollama serve &
server_pid=$!

until ollama list >/dev/null 2>&1; do
  sleep 2
done

if ! ollama show jobly-llm >/dev/null 2>&1; then
  ollama create jobly-llm -f /opt/jobly/Modelfile
fi

wait "$server_pid"
