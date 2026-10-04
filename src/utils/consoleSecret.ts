// Mensaje para quien abre la consola del navegador: los curiosos son
// justo el tipo de invitado que 403 quiere. Lleva al toque secreto.
export function printConsoleSecret() {
  try {
    const art = [
      '  ██╗  ██╗ ██████╗ ██████╗ ',
      '  ██║  ██║██╔═████╗╚════██╗',
      '  ███████║██║██╔██║ █████╔╝',
      '  ╚════██║████╔╝██║ ╚═══██╗',
      '       ██║╚██████╔╝██████╔╝',
      '       ╚═╝ ╚═════╝ ╚═════╝ ',
    ].join('\n');
    const gold = 'color:#e8cf8f;font-family:monospace;font-size:11px;line-height:1.1';
    const title = 'color:#fcf8f0;background:#722F37;font-family:serif;font-size:16px;letter-spacing:6px;padding:6px 14px';
    const body = 'color:#d8c7a3;font-family:Poppins,sans-serif;font-size:12px';
    console.log(`%c${art}`, gold);
    console.log('%cNO TODOS ENTRAN', title);
    console.log(
      `%cMiraste donde nadie mira. Código 403.\nToca el 403 de la portada: cuatro golpes, una pausa, tres golpes.\nO entra directo: ${window.location.origin}/?puerta=403`,
      body
    );
  } catch {
    // la consola no es crítica
  }
}
