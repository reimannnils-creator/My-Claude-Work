FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY sprachki sprachki
COPY modell modell
RUN chmod -R a+rX /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 SPRACHKI_HOST=0.0.0.0 SPRACHKI_MODELL=/app/modell
USER 65534:65534
CMD ["python", "-m", "sprachki.server"]
