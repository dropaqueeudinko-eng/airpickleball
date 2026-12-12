#!/bin/bash
cd "$(dirname "$0")"
echo "🚀 Publicando Air Pickleball..."

# Sincroniza o preview.html como index.html
cp preview.html index.html

git add index.html public/ CNAME deploy.sh .gitignore admin/ proposta/ assets/ supabase/
git commit -m "Atualização: $(date '+%d/%m/%Y %H:%M')"
git push origin main
echo "✅ Site atualizado em airpickleball.com.br"
