import express, { Application } from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import { config } from './config/env';
import { initializeStorage } from './services/fileStorage.service';
import contractsRoutes from './routes/contracts.routes';

/**
 * Point d'entrée de l'application backend Contrat Guard
 * 
 * Architecture : Express + TypeScript + Prisma
 * Priorité : Confidentialité et portabilité
 */

const app: Application = express();
const prisma = new PrismaClient();

// Middleware de logging sécurisé (ne log JAMAIS le contenu des contrats)
app.use((req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    // Log minimaliste : méthode, URL, statut, durée
    console.log(`${req.method} ${req.path} - ${res.statusCode} - ${duration}ms`);
  });
  
  next();
});

// Middleware de base
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'contrat-guard-backend',
  });
});

// Routes API
app.use('/api', contractsRoutes);

// Route 404
app.use((req, res) => {
  res.status(404).json({
    error: 'Route not found',
    path: req.path,
  });
});

// Gestionnaire d'erreurs global
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('❌ Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
  });
});

/**
 * Initialisation et démarrage du serveur
 */
async function startServer() {
  try {
    // Initialiser le système de stockage
    await initializeStorage();
    console.log('✅ Storage system initialized');

    // Tester la connexion à la base de données
    await prisma.$connect();
    console.log('✅ Database connected');

    // Démarrer le serveur
    app.listen(config.port, () => {
      console.log('');
      console.log('🚀 Contrat Guard Backend');
      console.log(`📡 Server running on port ${config.port}`);
      console.log(`🌍 Environment: ${config.nodeEnv}`);
      console.log(`📁 Storage path: ${config.contractsStoragePath}`);
      console.log('');
      console.log('Endpoints:');
      console.log(`  - POST   /api/contracts`);
      console.log(`  - GET    /api/contracts`);
      console.log(`  - GET    /api/contracts/:id`);
      console.log(`  - GET    /api/contracts/:id/analysis`);
      console.log(`  - GET    /api/contracts/:id/text`);
      console.log('');
    });

  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Gestion propre de l'arrêt
process.on('SIGTERM', async () => {
  console.log('⚠️  SIGTERM received, shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('⚠️  SIGINT received, shutting down gracefully...');
  await prisma.$disconnect();
  process.exit(0);
});

// Démarrer l'application
startServer();

