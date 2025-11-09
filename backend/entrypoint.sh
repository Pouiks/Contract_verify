#!/bin/sh

# Script d'entrée pour attendre que la base de données soit prête
# et exécuter les migrations Prisma avant de démarrer l'application

echo "⏳ Waiting for database to be ready..."

# Attendre que PostgreSQL soit disponible
sleep 5

# Essayer de se connecter jusqu'à ce que ça marche
MAX_RETRIES=30
RETRY_COUNT=0

while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
  echo "🔄 Attempting to connect to database (attempt $((RETRY_COUNT + 1))/$MAX_RETRIES)..."
  
  if npx prisma migrate deploy 2>&1 | tee /tmp/prisma_output.log; then
    echo "✅ Migrations completed successfully!"
    break
  else
    echo "⚠️  Migration attempt failed, retrying in 3 seconds..."
    RETRY_COUNT=$((RETRY_COUNT + 1))
    sleep 3
  fi
done

if [ $RETRY_COUNT -eq $MAX_RETRIES ]; then
  echo "❌ Failed to connect to database after $MAX_RETRIES attempts"
  exit 1
fi

echo "🚀 Starting application..."

# Démarrer l'application
exec npm start

