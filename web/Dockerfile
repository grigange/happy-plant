FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py /app/app.py
COPY plants.json /app/plants.json
COPY static /app/static

EXPOSE 8080

# -u = unbuffered so `docker logs` shows ingestion live
CMD ["python", "-u", "app.py"]
