# Rule-based API. Build from the repository root:
#   docker build -f backend/Dockerfile -t insightx-api .
FROM python:3.15-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    API_HOST=0.0.0.0 \
    API_PORT=8000

WORKDIR /app
COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/api ./api
COPY backend/rules ./rules

RUN useradd --system --no-create-home insightx
USER insightx

EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/ready', timeout=2).status == 200 else 1)"

# One worker per container: the rate limiter and run history are in-process.
CMD ["python", "-m", "uvicorn", "security_agent_rulebased:app", "--app-dir", "api", "--host", "0.0.0.0", "--port", "8000"]
