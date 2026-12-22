export default async function handler(req, res) {
  // 1. Verificação de inscrição do Google (GET)
  if (req.method === 'GET') {
    const challenge = req.query['hub.challenge'];
    if (challenge) {
      res.setHeader('Content-Type', 'text/plain');
      return res.status(200).send(challenge);
    }
    return res.status(400).send('Faltando hub.challenge');
  }

  // 2. Recebimento da notificação do YouTube (POST)
  if (req.method === 'POST') {
    const xmlData = typeof req.body === 'string' ? req.body : '';

    // Extrai ID do vídeo, data de publicação e data de atualização
    const videoId = xmlData.match(/<yt:videoId>(.*?)<\/yt:videoId>/)?.[1];
    const publishedStr = xmlData.match(/<published>(.*?)<\/published>/)?.[1];
    const updatedStr = xmlData.match(/<updated>(.*?)<\/updated>/)?.[1];

    if (!videoId || !publishedStr || !updatedStr) {
      return res.status(204).end();
    }

    const publishedTime = new Date(publishedStr).getTime();
    const updatedTime = new Date(updatedStr).getTime();
    const diffMinutes = Math.abs(updatedTime - publishedTime) / (1000 * 60);

    // Filtro: Se updated for mais de 5 minutos após published, é edição de vídeo antigo
    if (diffMinutes > 5) {
      console.log(`Edição ignorada para o vídeo ${videoId} (diff: ${diffMinutes.toFixed(1)} min)`);
      return res.status(204).end();
    }

    console.log(`Novo vídeo detectado: ${videoId}. Disparando build no GitHub...`);

    // 3. Dispara o workflow de build no GitHub via API
    try {
      const { GITHUB_TOKEN, GITHUB_OWNER, GITHUB_REPO, GITHUB_WORKFLOW_FILE } = process.env;

      const response = await fetch(
        `https://github.com{GITHUB_OWNER}/${GITHUB_REPO}/actions/workflows/${GITHUB_WORKFLOW_FILE}/dispatches`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${GITHUB_TOKEN}`,
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            ref: 'main', // Altere para 'master' se for a sua branch principal
            inputs: {
              video_id: videoId // Opcional: passa o ID do vídeo caso seu .yml utilize inputs
            }
          }),
        }
      );

      if (!response.ok) {
        console.error('Erro ao disparar GitHub Action:', await response.text());
      }
    } catch (error) {
      console.error('Falha na requisição para o GitHub:', error);
    }

    return res.status(204).end();
  }

  return res.status(405).send('Método não permitido');
}
