import {
  SESSION_TTL_MS,
  SIGN_IN_CODE_LOCKOUT_MS,
  SIGN_IN_CODE_MAX_ATTEMPTS,
  SIGN_IN_CODE_TTL_MS,
} from "../server/tokens.ts";

/**
 * The privacy note for the cloud copy (/privacidade), in pt-PT. It is data, so a test can read
 * every word and the page and the tests cannot drift apart. Every figure that comes from the code
 * comes from the same constant. Editing what it says about what is stored, where or for how long
 * means a new CONSENT_VERSION (consent.ts): a parent agreed to the old text, not the new one.
 *
 * It is written from what the code does (ADR 0001), not reviewed by a lawyer. The maintainer
 * dropped that review as a condition for turning the feature on (ADR 0001, "Closing note"), so
 * nothing here may say or imply it happened.
 */

export const PRIVACY_CONTACT_NAME = "Kairan Moraes";
export const PRIVACY_CONTACT_EMAIL = "privacidade@kairanlabs.com";

const minutes = (ms: number) => ms / 60_000;
const days = (ms: number) => ms / 86_400_000;

export type PrivacySection = { heading: string; paragraphs: string[] };

export const PRIVACY_NOTE: { title: string; version: string; intro: string; sections: PrivacySection[] } = {
  title: "Nota de privacidade",
  version: "12 de dezembro de 2026",
  intro:
    "Esta nota explica o que acontece aos seus dados quando liga o NapTap à cópia na nuvem. Sem a cópia na nuvem, o diário fica só neste telemóvel e nada disto se aplica.",
  sections: [
    {
      heading: "Quem trata os dados",
      paragraphs: [
        `${PRIVACY_CONTACT_NAME} é o responsável pelo tratamento. Pode escrever para ${PRIVACY_CONTACT_EMAIL} sobre qualquer ponto desta nota.`,
      ],
    },
    {
      heading: "O que é guardado",
      paragraphs: [
        "O seu email. O diário do bebé tal como está no telemóvel: os registos de sono, mamadas, fraldas, medicamentos com as doses, e as notas que escreveu, incluindo notas de saúde, e os valores da rotina de sono que ajustou para a idade do bebé. São dados de saúde de uma criança. O nome e a data de nascimento do bebé ficam só no telemóvel e não vão para a cópia; se os escrever numa nota ou no nome de um tipo de registo, vão com ela.",
        "Se usar o assistente, os registos que ele lhe envia e a chave do assistente. Um cookie com a sessão neste telemóvel.",
      ],
    },
    {
      heading: "Para que serve",
      paragraphs: [
        "Só para recuperar o diário se perder ou trocar de telemóvel, e para o assistente lhe entregar registos. Não usamos os dados para publicidade e não os vendemos.",
        "O fundamento é o seu consentimento explícito, que dá ao aceitar esta nota antes de entrar. Ao aceitar, declara que tem responsabilidade parental pela criança cujo diário é guardado. Pode retirar o consentimento quando quiser apagando a conta, como explicado abaixo.",
        "A cópia na nuvem é opcional: sem ela, o NapTap funciona da mesma forma neste telemóvel. Não tomamos decisões automatizadas nem definimos perfis com os seus dados.",
      ],
    },
    {
      heading: "Onde fica",
      paragraphs: [
        "A cópia fica numa base de dados Neon em Frankfurt, na União Europeia, e é tratada por funções da Vercel na mesma região. O email com o código de entrada é enviado pela Resend, também numa região da União Europeia.",
        "O email com o código de entrada vem sem rastreio de cliques ou aberturas.",
        "A Neon, a Vercel e a Resend são subcontratantes: tratam os dados apenas por nossa conta, ao abrigo de um acordo de tratamento de dados com cada uma.",
        "São empresas dos Estados Unidos. Os dados ficam guardados na União Europeia, mas elas e os seus próprios subcontratantes podem aceder-lhes a partir de fora dela, por exemplo para suporte técnico. Essas transferências estão protegidas pelo Quadro de Privacidade de Dados UE-EUA ou por cláusulas contratuais-tipo aprovadas pela Comissão Europeia.",
      ],
    },
    {
      heading: "Durante quanto tempo",
      paragraphs: [
        "O email e a cópia ficam até apagar a conta. Não apagamos contas por inatividade.",
        `O código de entrada vale ${minutes(SIGN_IN_CODE_TTL_MS)} minutos e só funciona uma vez. Contamos as tentativas erradas no código: ao fim de ${SIGN_IN_CODE_MAX_ATTEMPTS}, bloqueamos novas entradas durante ${minutes(SIGN_IN_CODE_LOCKOUT_MS)} minutos; os bloqueios são limpos ao entrar e removidos na limpeza diária ou ao apagar a conta. A sessão neste telemóvel vale ${days(SESSION_TTL_MS)} dias. Os contadores contra abusos guardam um resumo (hash) da rede de onde pediu ou verificou o código, não o endereço em si. Não é anónimo: quem já conhece o endereço consegue confirmá-lo. Apagamos esses registos ao fim de um dia (uma hora para verificações), numa limpeza que corre uma vez por dia, por isso podem ficar até dois dias.`,
        "Para impedir pedidos repetidos de código para o mesmo email, guardamos ainda um resumo (hash) do email, que pelo mesmo motivo não é anónimo. A limpeza diária apaga-o depois de uma hora, por isso pode ficar até um dia e uma hora; apagar a conta apaga-o logo.",
      ],
    },
    {
      heading: "Como apagar",
      paragraphs: [
        "Em Conta, toque em Apagar a conta. Isto apaga o email, a cópia na nuvem e as sessões. O diário que está no telemóvel fica.",
        "Depois de apagar, o email e o código de entrada ainda podem existir por pouco tempo fora da nossa base de dados: no histórico técnico da Neon e no registo de emails enviados da Resend. Esses fornecedores apagam-nos ao fim de um período curto que eles definem.",
      ],
    },
    {
      heading: "Os seus direitos",
      paragraphs: [
        `Pode pedir acesso aos dados, a sua correção, a sua eliminação, a limitação do tratamento e uma cópia num formato que se possa ler, escrevendo para ${PRIVACY_CONTACT_EMAIL}. Hoje a cópia é enviada por nós, a pedido: a aplicação ainda não a exporta sozinha.`,
        "Para confirmar que o pedido é seu, respondemos só para o email da conta, e pedimos que confirme o pedido a partir dele.",
        "Tem também o direito de apresentar queixa à Comissão Nacional de Proteção de Dados (CNPD).",
      ],
    },
    {
      heading: "Mudanças",
      paragraphs: [
        "Se esta nota mudar no que é guardado, onde ou por quanto tempo, a aplicação volta a pedir que a aceite antes de uma nova entrada.",
      ],
    },
  ],
};

/** Every word of the note, for tests that read the whole thing. */
export function privacyNoteText(): string[] {
  return [
    PRIVACY_NOTE.title,
    PRIVACY_NOTE.intro,
    ...PRIVACY_NOTE.sections.flatMap((section) => [section.heading, ...section.paragraphs]),
  ];
}
