# Local language model in Jobly

## Existing runtime

compose.yaml starts Ollama. infra/llm/Modelfile downloads YandexGPT 5 Lite 8B Instruct in GGUF Q4_K_M quantization and creates the Ollama tag jobly-llm. Ollama serves an OpenAI-compatible API inside the Docker network at http://llm:11434/v1. Model files live in the ollama-data volume. The initial download takes time and disk space.

`powershell
docker compose up -d llm
docker compose logs -f llm
docker compose exec llm ollama list
docker compose exec llm ollama show jobly-llm
`

Compose defines LLM_BASE_URL, LLM_MODEL, LLM_TIMEOUT_SECONDS, LLM_MAX_CONCURRENCY, and LLM_MODE for the API. However, the current API has no generation handlers, so those variables alone do not mean the application uses the model. documentation/api-endpoints.md is a planned API contract, not evidence that these features are implemented.

## Dataset and training

dataset/train.jsonl has 130 records and dataset/validation.jsonl has 35. Each line is a JSON object with a messages array containing user and ssistant turns. The educational examples cover skill extraction and matching, resume text adaptation, and cover letters. The dataset is small and synthetic; evaluate results manually on held-out examples. Do not add real personal resumes.


otebooks/jobly_finetuning.ipynb provides a QLoRA experiment for Google Colab with a GPU. Copy dataset to Google Drive/MyDrive/Jobly/dataset, then run notebook cells from top to bottom. The LoRA adapter is saved to Google Drive/MyDrive/Jobly/lora_adapter; neither model weights nor adapters belong in Git.

## Training output and Ollama

Colab produces a PEFT/LoRA adapter for the Transformers base model, not a ready GGUF model. Ollama continues to run the base quantized model from infra/llm/Modelfile. Applying the adapter requires a compatible merge/conversion to GGUF, license and quality checks, then updating the Ollama model definition and testing. Do not point the current Modelfile directly at the adapter.

References: [YandexGPT 5 Lite Instruct](https://huggingface.co/yandex/YandexGPT-5-Lite-8B-instruct), [Ollama GGUF import](https://ollama.com/blog/improved-performance-and-model-support-with-gguf).
