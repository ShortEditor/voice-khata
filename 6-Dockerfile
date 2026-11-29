FROM python:3.12-slim
WORKDIR /app
COPY server.py ./
COPY index.html app.js style.css ./
EXPOSE 3000
CMD ["python", "server.py"]
