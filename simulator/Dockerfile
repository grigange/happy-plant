FROM python:3.12-slim

# Pin paho-mqtt 1.x for the stable Client() API used by plant_sim.py
RUN pip install --no-cache-dir paho-mqtt==1.6.1

WORKDIR /app
COPY plant_sim.py /app/plant_sim.py

# -u = unbuffered so `docker logs` shows readings live
CMD ["python", "-u", "plant_sim.py"]
