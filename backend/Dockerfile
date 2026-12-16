FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
ARG WITH_SEARCH=0
RUN if [ "$WITH_SEARCH" = 1 ]; then pip install --no-cache-dir optuna==4.5.0; fi
COPY backend /app/backend
COPY ml /app/ml
COPY scripts /app/scripts
RUN mkdir -p /app/data && useradd -m bridge && chown -R bridge:bridge /app
USER bridge
EXPOSE 8000
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
