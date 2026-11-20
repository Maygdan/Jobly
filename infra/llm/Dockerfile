FROM ollama/ollama:latest

COPY Modelfile /opt/jobly/Modelfile
COPY entrypoint.sh /usr/local/bin/jobly-ollama-entrypoint
RUN chmod +x /usr/local/bin/jobly-ollama-entrypoint

EXPOSE 11434
ENTRYPOINT ["/usr/local/bin/jobly-ollama-entrypoint"]
