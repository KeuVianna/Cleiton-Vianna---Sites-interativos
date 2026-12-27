// A voz do guia. Só fala com o som ligado, uma vez por lugar, e mostra a legenda do que diz.
const LINES = {
  hero: ['inicio', 'Oi! Que bom que você veio! Role a página e voe pela ilha.'],
  sobre: ['sobre', 'Esta é a cabana. Aqui, cada site é um pequeno mundo.'],
  projetos: ['projetos', 'Chegamos na galeria! Clique numa tela para abrir o projeto.'],
  faco: ['faco', 'Na oficina, cada bloco é um serviço do Cleiton.'],
  como: ['como', 'Funciona assim: uma conversa, uma prévia e o seu site no ar!'],
  contato: ['contato', 'Anoiteceu, e o farol acendeu. Bora construir o seu?'],
  caminhar: ['caminhar', 'Agora é com você! Tem cinco cristais escondidos por aqui.'],
  final: ['final', 'Você achou todos! Olha só esses fogos!']
};
export function createGuide({ audio, onSpeak }) {
  const el = document.querySelector('#speech'), said = new Set();
  let cur = null;
  function stop() { if (cur) { cur.pause(); cur = null; } el.classList.remove('is-on'); audio.duck(false); }
  return {
    stop,
    say(key) {
      if (!audio.on || said.has(key) || !LINES[key]) return;
      stop();
      const [file, text] = LINES[key], a = new Audio(`assets/voz/${file}.mp3`);
      a.volume = 0.9;
      cur = a;
      a.onended = () => { if (cur === a) stop(); };
      a.play().then(() => {
        if (cur !== a) { a.pause(); return; }
        said.add(key); el.querySelector('p').textContent = text; el.classList.add('is-on'); audio.duck(true); onSpeak?.();
      }).catch(() => { if (cur === a) stop(); });
    }
  };
}
