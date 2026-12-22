# ZYPhor Cloud

Plataforma web de hospedagem e gerenciamento de projetos, com autenticação pelo Discord.

## Stack
- TypeScript 5 (painel do cliente, compilado para JavaScript no navegador)
- HTML5 e CSS3
- Node.js 20+
- Express
- Armazenamento JSON local (adequado apenas para instância única e baixo volume)
- Frontend servido pelo próprio backend
- Discord OAuth2 (escopo `identify`, sem solicitar e-mail)

## Executar
1. Instale Node.js 20 ou superior.
2. Execute `npm install`.
3. Copie `.env.example` para `.env` e configure as variáveis.
4. No Discord Developer Portal, configure o OAuth2 Redirect URI exatamente igual a `DISCORD_REDIRECT_URI`.
5. Execute `npm start`.
6. Abra `http://localhost:3000`.

## Configuração Discord OAuth
- `DISCORD_CLIENT_ID`: Application ID do app Discord.
- `DISCORD_CLIENT_SECRET`: OAuth2 Client Secret; mantenha somente nas variáveis privadas do host.
- `DISCORD_REDIRECT_URI`: URL pública de `/auth/discord/callback), cadastrada também no Discord Developer Portal.
- `OWNER_DISCORD_ID`: ID numérico da conta Discord do proprietário.
- O login solicita somente o escopo `identify`; não solicita e-mail, acesso a servidores ou permissões de bot.
- O estado OAuth é validado por cookie HttpOnly e comparação segura antes de trocar o código.
- O primeiro login Discord cria a conta automaticamente. O papel de Owner é atribuído exclusivamente quando o ID Discord coincide com `OWNER_DISCORD_ID`.

## Segurança e implantação
- Configure `SESSION_SECRET` com pelo menos 32 caracteres aleatórios em produção.
- Use HTTPS em produção.
- O diretório `data` precisa estar em disco persistente.
- Não use várias instâncias com o armazenamento JSON.
- Nunca coloque segredos no frontend ou no Git. OAuth Client Secret, SESSION_SECRET e credenciais de pagamento devem ficar somente nas variáveis privadas do host.
- Cookies de sessão são `HttpOnly`, `SameSite=Lax` e `Secure` em produção; alterações na API bloqueiam origens externas.
- Gravações no arquivo JSON são serializadas para evitar colisões de arquivos temporários em requisições simultâneas.

## Estado das integrações
O login Discord, sessão, projetos e catálogo de planos possuem implementação no backend. O OAuth ainda exige configurar Client ID, Client Secret e Redirect URI no Discord e no host antes de funcionar em produção. O checkout Pix/WyviPay permanece desativado até configurar e validar o contrato real da API e a assinatura do webhook. Criar um projeto registra os dados; não compila nem hospeda automaticamente APK, IPA, EXE ou bots.

## Tipos de projeto
Bot, site, aplicação web, Android, iOS e desktop. Pipelines de build/publicação e infraestrutura de hospedagem são módulos separados e ainda precisam ser implementados.
