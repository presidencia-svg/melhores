// Regras puras do convite para votar (sem banco e sem rede).

// DDD + ultimos 8 digitos. Mesma regra de convite_phone_key() no banco.
export function chaveTelefone(valor: string | null | undefined): string | null {
  let d = (valor ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length !== 10 && d.length !== 11) return null;
  return d.slice(0, 2) + d.slice(-8);
}

// Ha cadastro com e-mail, CPF ou nome inteiro grudado no lugar do nome.
// Na duvida devolve "" e a mensagem usa a saudacao neutra.
export function limparNome(valor: string): string {
  const n = valor.trim();
  if (!/^\p{L}[\p{L}'’-]{1,14}$/u.test(n) || !/[aeiouyáàâãéêíóôõúü]/iu.test(n)) {
    return "";
  }
  return n
    .toLocaleLowerCase("pt-BR")
    .replace(/(^|[-'’])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase("pt-BR"));
}

// Pedido de saida, pelo botao ou escrito. Na duvida, considera que quer sair.
const PEDIDOS_SAIDA = [
  /^\W*(pare|parem|parar|para|sair|sai|stop|cancela|cancelar|cancele|remover|remova|nao quero|nao|chega)( (por favor|pfv?|obrigad[oa]))?\W*$/,
  /\b(quero|queria|gostaria de|desejo|prefiro|posso|como faco (pra|para)) (me )?(sair|cancelar|remover)\b/,
  /\bsa(ir|i|io) d(a|essa|esta) lista\b/,
  /\bme (tir|retir|remov|exclu|apag|bloque)\w*/,
  /\b(tir|retir|remov|exclu|apag)\w* (o )?meu (numero|contato|telefone|cadastro|zap|whats\w*)/,
  /\bnao (quero|desejo|gostaria|autorizo|autorizei|aceito)\b.*\b(receb\w*|mensage\w*|msgs?|contato|participar|isso|mais)\b/,
  /\b(nao|nunca|parem?|parar?) (de )?(me )?(mais )?(manda|mande|mandem|mandar|envia|envie|enviem|enviar|perturb\w*|incomod\w*)\b(?!.*\bcodigo\b)/,
  /\b(descadastr\w*|desinscrev\w*|unsubscribe|spam)\b/,
];
export function querSair(texto: string | undefined): boolean {
  const t = (texto ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").slice(0, 1000);
  return PEDIDOS_SAIDA.some((re) => re.test(t));
}

// Erros da Meta que sao do numero/conta, nao da pessoa: para tudo.
const CODIGOS_PAUSA = new Set([
  131048, 131031, 368, 131042, 131045, 133010, 0, 190, 3, 10, 131008, 131030,
  130497, 132000, 132001, 132015, 132016,
]);
export function erroPausaTudo(codigo: number | null | undefined): boolean {
  return codigo != null && CODIGOS_PAUSA.has(codigo);
}
// A pessoa bloqueou divulgacao pelo proprio WhatsApp.
export const CODIGO_PESSOA_SAIU = 131050;

// Freio: muita gente saindo ou muita falha entre os envios recentes.
export function motivoFreio(enviados: number, sairam: number, falhas: number): string | null {
  if (sairam >= 6 && sairam / enviados > 0.03) {
    return `${sairam} de ${enviados} pessoas pediram para sair (mais de 3%)`;
  }
  if (falhas >= 20 && falhas / (enviados + falhas) > 0.15) {
    return `${falhas} falhas em ${enviados + falhas} envios (mais de 15%)`;
  }
  return null;
}

export type ContatoImportado = {
  phone_key: string;
  telefone: string;
  primeiro_nome: string;
  origem: string;
  autorizou_em: string;
};

function lerCsv(texto: string): string[][] {
  const linhas: string[][] = [];
  let linha: string[] = [];
  let campo = "";
  let aspas = false;
  const t = texto.replace(/^\uFEFF/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (aspas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ",") { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (campo !== "" || linha.length > 0) { linha.push(campo); linhas.push(linha); }
      linha = []; campo = "";
    } else campo += c;
  }
  if (campo !== "" || linha.length > 0) { linha.push(campo); linhas.push(linha); }
  return linhas;
}

// Le o arquivo exportado do Cupom Pro. Tudo ou nada: arquivo cortado, sem
// cidade ou com contato sem autorizacao e recusado inteiro.
export function lerArquivo(
  texto: string
): { ok: true; contatos: ContatoImportado[]; semNome: number } | { ok: false; erro: string } {
  const [cab, ...linhas] = lerCsv(texto);
  const col = (n: string) => (cab ?? []).findIndex((c) => c.trim() === n);
  const [iParte, iTotal, iPessoas, iContatos] = ["parte", "total", "pessoas", "contatos"].map(col);
  if ([iParte, iTotal, iPessoas, iContatos].some((i) => i! < 0) || linhas.length === 0) {
    return { ok: false, erro: "Este não é o arquivo exportado do Cupom Pro." };
  }
  const total = Number(linhas[0]![iTotal!]);
  const vistos = new Map<string, ContatoImportado>();
  let semNome = 0;
  for (const [n, l] of linhas.entries()) {
    const registros = (l[iContatos!] ?? "").split("|");
    if (
      Number(l[iParte!]) !== n + 1 ||
      Number(l[iTotal!]) !== total ||
      Number(l[iPessoas!]) !== registros.length
    ) {
      return { ok: false, erro: `Arquivo incompleto ou fora de ordem na parte ${n + 1}.` };
    }
    for (const r of registros) {
      const [nome = "", fone = "", origem = "", em = "", local] = r.split(";");
      if (local === undefined) {
        return { ok: false, erro: "Este arquivo não informa a cidade. Use a exportação só de Aracaju." };
      }
      if (local !== "cidade" && local !== "cep") {
        return { ok: false, erro: `Há contato que não é de Aracaju na parte ${n + 1}.` };
      }
      const chave = chaveTelefone(fone);
      const data = new Date(em);
      if (!chave || !/^[1-9]\d9\d{8}$/.test(fone) || !em || Number.isNaN(data.getTime()) || !origem) {
        return { ok: false, erro: `Há contato inválido ou sem autorização na parte ${n + 1}.` };
      }
      const primeiro_nome = limparNome(nome);
      if (!primeiro_nome) semNome++;
      vistos.set(chave, { phone_key: chave, telefone: fone, primeiro_nome, origem, autorizou_em: data.toISOString() });
    }
  }
  if (vistos.size !== total) {
    return { ok: false, erro: `O arquivo diz ter ${total} pessoas, mas trouxe ${vistos.size}.` };
  }
  return { ok: true, contatos: [...vistos.values()], semNome };
}
