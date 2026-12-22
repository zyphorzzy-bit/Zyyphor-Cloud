# ZYPhor Cloud

Plataforma web para organizar projetos e serviços de criação.

## Stack
- Node.js 20+
- Express
- Armazenamento JSON local (adequado apenas para instância única e baixo volume)
- Frontend servido pelo próprio backend

## Executar
1. Instale Node.js 20 ou superior.
2. Execute `npm install`.
3. Copie `.env.example` para `.env` e configure os valores.
4. Execute `npm start`.
5. Abra `http://localhost:3000`.

## Segurança e implantação
- Configure `SESSION_SECRET` e `OWNER_EMAIL` no ambiente do servidor.
- Use HTTPS em produção.
- O diretório `data` precisa estar em disco persistente.
- Não use várias instâncias com o armazenamento JSON.
- Nunca coloque chaves privadas no frontend ou no Git. O segredo de sessão e as credenciais WyviPay devem ficar somente nas variáveis privadas do host.
- Cookies de sessão são `HttpOnly`, `SameSite=Lax` e `Secure` em produção; alterações na API bloqueiam origens externas.
- Gravações no arquivo JSON são serializadas para evitar colisões de arquivos temporários em requisições simultâneas.
- O primeiro cadastro com o e-mail configurado em `OWNER_EMAIL` recebe o papel de proprietário. Configure-o antes de iniciar o serviço.

## Estado das integrações
O cadastro, login, sessão, projetos e catálogo de planos têm implementação local. O checkout Pix/WyviPay permanece desativado até configurar e validar o contrato real da API e a assinatura do webhook. Criar um projeto registra os dados; não compila nem hospeda automaticamente APK, IPA, EXE ou bots.

## Tipos de projeto
Bot, site, aplicação web, Android, iOS e desktop. Pipelines de build/publicação são módulos separados e exigem ferramentas/credenciais específicas.
