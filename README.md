# Contrat Guard - POC

## 🎯 Description

**Contrat Guard** est un POC (Proof of Concept) 100% local permettant d'analyser des contrats (PDF ou DOCX) de manière confidentielle. Le système stocke les fichiers localement, effectue une **analyse IA réelle avec Ollama (mistral:7b)**, et restitue les résultats via une interface web moderne.

## ⚠️ Confidentialité

Ce POC a été conçu avec la confidentialité comme priorité absolue :

- ✅ **100% local** : Aucun appel HTTP externe
- ✅ **Pas de télémétrie** : Aucune donnée n'est envoyée à des services tiers
- ✅ **Logs sécurisés** : Les logs ne contiennent jamais le contenu des contrats
- ✅ **Portable** : Peut être copié sur une clé USB et déployé sur n'importe quel PC

## 🏗️ Architecture

Le projet est structuré en monorepo avec :

- **Frontend** : Next.js 14 + TypeScript + Tailwind CSS
- **Backend** : Node.js + Express + TypeScript + Prisma
- **Base de données** : PostgreSQL
- **IA** : Ollama avec mistral:7b pour l'analyse juridique
- **Déploiement** : Docker Compose

```
/ContratAuto
├── docker-compose.yml      # Orchestration des services
├── frontend/               # Application web Next.js
├── backend/                # API REST Node.js
├── data/                   # Stockage local des contrats
└── ollama (Docker)         # Service IA local
```

## 🚀 Démarrage rapide

### Prérequis

- Docker
- Docker Compose

**C'est tout !** Aucune autre dépendance n'est nécessaire.

### Lancement

1. Clonez ou copiez ce dossier sur votre machine

2. Lancez le projet :

```bash
docker compose up --build
```

3. **IMPORTANT** : Télécharger le modèle IA (première fois uniquement) :

```bash
docker compose exec ollama ollama pull mistral:7b
```

Cette opération télécharge le modèle mistral:7b (~4GB). C'est nécessaire **une seule fois**.

4. Accédez à l'application :
   - **Frontend** : http://localhost:3000
   - **Backend API** : http://localhost:4000
   - **Ollama API** : http://localhost:11434 (usage interne)

### Arrêt

```bash
docker compose down
```

Pour supprimer également les volumes (base de données + fichiers) :

```bash
docker compose down -v
```

## 📡 Endpoints API

### Contrats

- `POST /api/contracts` - Upload d'un nouveau contrat
  - Body : multipart/form-data avec `file` et `name`
  - Déclenche automatiquement une analyse asynchrone

- `GET /api/contracts` - Liste de tous les contrats
  - Query params : `page` (défaut: 1), `limit` (défaut: 10)

- `GET /api/contracts/:id` - Détails d'un contrat spécifique

- `GET /api/contracts/:id/analysis` - Résultats de l'analyse
  - Retourne le score global et les critères évalués

- `GET /api/contracts/:id/text` - Texte extrait du contrat

### Statuts des contrats

- `UPLOADED` : Contrat uploadé, en attente d'analyse
- `PROCESSING` : Analyse en cours
- `DONE` : Analyse terminée
- `ERROR` : Erreur lors de l'analyse

## 🔍 Critères d'analyse

Le POC évalue les contrats selon 7 catégories de critères :

1. **Propriété intellectuelle** - Propriété du code et des livrables
2. **Responsabilité et garanties** - Limitation de responsabilité
3. **Confidentialité et protection des données** - RGPD et NDA
4. **Réversibilité et portabilité** - Récupération des données
5. **Conditions financières** - Tarification et pénalités
6. **Durée et résiliation** - Engagement et conditions de sortie
7. **Droit applicable** - Juridiction et arbitrage

Chaque critère est évalué avec :
- **Statut** : OK, À NÉGOCIER, MANQUANT, INCONCLUANT
- **Niveau de risque** : LOW, MEDIUM, HIGH
- **Résumé** : Description courte de l'évaluation

## 🧪 Tests

Pour lancer les tests unitaires du backend (en mode développement) :

```bash
cd backend
npm install
npm test
```

## 📂 Structure détaillée

### Frontend

```
frontend/src/
├── app/
│   ├── layout.tsx              # Layout principal
│   ├── page.tsx                # Page d'accueil
│   ├── upload/page.tsx         # Page de dépôt
│   └── contracts/[id]/page.tsx # Page détail
├── components/
│   ├── ContractList.tsx        # Liste des contrats
│   ├── ContractForm.tsx        # Formulaire d'upload
│   ├── AnalysisResults.tsx     # Résultats d'analyse
│   └── ContractText.tsx        # Texte du contrat
└── lib/
    └── api.ts                  # Client API
```

### Backend

```
backend/src/
├── index.ts                    # Point d'entrée Express
├── config/env.ts               # Configuration
├── services/
│   ├── fileStorage.service.ts  # Gestion des fichiers
│   ├── textExtraction.service.ts # Extraction PDF/DOCX
│   └── analysis.service.ts     # Moteur d'analyse
├── routes/contracts.routes.ts  # Routes REST
├── controllers/contracts.controller.ts
└── data/analysisCriteria.ts    # Définition des critères
```

## ⚙️ Configuration

Les variables d'environnement sont configurées dans le `docker-compose.yml`. Pour un déploiement personnalisé, vous pouvez créer un fichier `.env` à la racine :

```env
# Base de données
POSTGRES_USER=contractguard
POSTGRES_PASSWORD=secure_password
POSTGRES_DB=contractguard_db

# Backend
DATABASE_URL=postgresql://contractguard:secure_password@db:5432/contractguard_db
CONTRACTS_STORAGE_PATH=/data/contracts
PORT=4000

# Ollama (IA)
USE_AI_ANALYSIS=true                # true = IA réelle, false = simulé
OLLAMA_HOST=http://ollama:11434
OLLAMA_MODEL=mistral:7b             # Modèle utilisé

# Frontend
NEXT_PUBLIC_API_URL=http://localhost:4000
```

### 🤖 Configuration IA

- **Analyse IA activée** : `USE_AI_ANALYSIS=true` (par défaut)
- **Analyse simulée** : `USE_AI_ANALYSIS=false` (pour tests rapides sans télécharger le modèle)

#### Modèles disponibles

| Modèle | Taille | RAM requise | Qualité FR |
|--------|--------|-------------|------------|
| `mistral:7b` | ~4GB | 8GB | ⭐⭐⭐⭐ (recommandé) |
| `mixtral:8x7b` | ~26GB | 32GB | ⭐⭐⭐⭐⭐ |
| `llama3:8b` | ~4.7GB | 8GB | ⭐⭐⭐ |

Pour changer de modèle :

```bash
# Télécharger un autre modèle
docker compose exec ollama ollama pull mixtral:8x7b

# Modifier OLLAMA_MODEL dans docker-compose.yml
# Puis redémarrer
docker compose restart backend
```

## 🤖 Analyse IA avec Ollama

Le POC utilise **Ollama** avec le modèle **mistral:7b** pour une analyse juridique réelle et locale.

### Comment ça fonctionne

1. **Extraction du texte** : Le système extrait le texte du PDF/DOCX
2. **Analyse par critère** : Chaque critère juridique est analysé individuellement par l'IA
3. **Génération de résultats** : L'IA identifie les clauses pertinentes, les problèmes et recommandations
4. **Agrégation** : Un score global est calculé

### Fallback intelligent

Si Ollama n'est pas disponible ou le modèle non téléchargé :
- ✅ Le système bascule automatiquement en **mode simulé**
- ⚠️ Un avertissement est loggé dans les logs backend
- 💡 L'utilisateur peut continuer à tester le système

```bash
# Vérifier les logs pour voir quel mode est utilisé
docker compose logs backend | grep "analyse"

# Mode IA : "🤖 Utilisation d'Ollama (mistral:7b) pour l'analyse IA"
# Mode simulé : "🎭 Utilisation de l'analyse simulée"
```

### Améliorations futures

- **Fine-tuning IA** : Entraîner le modèle sur vos contrats spécifiques
- **Export PDF** : Génération de rapports professionnels
- **Comparaison de contrats** : Diff entre versions
- **Notifications** : Alertes sur clauses critiques
- **Authentification** : Multi-utilisateurs avec rôles
- **Recherche avancée** : Full-text dans tous les contrats
- **Tableau de bord** : Statistiques et métriques

## 🛠️ Développement local

Si vous souhaitez développer sans Docker :

### Backend

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run dev
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## 📝 Limitations

- **Analyse IA locale** : Nécessite ~8GB de RAM pour mistral:7b. L'analyse prend quelques minutes pour 21 critères.
- **Pas d'authentification** : Pas de gestion d'utilisateurs (à ajouter pour production)
- **Extraction limitée** : L'extraction de texte fonctionne bien pour les PDF et DOCX standards, mais peut échouer sur des formats complexes ou scannés
- **Pas de gestion de versions** : Un seul fichier par contrat
- **GPU optionnel** : Fonctionne sur CPU, mais un GPU NVIDIA accélère considérablement l'analyse

## 📜 Licence

Ce POC est fourni à titre de démonstration. Tous droits réservés.

## 🤝 Support

Pour toute question ou problème, consultez les logs Docker :

```bash
docker compose logs -f
```

Pour redémarrer un service spécifique :

```bash
docker compose restart backend
docker compose restart frontend
```

