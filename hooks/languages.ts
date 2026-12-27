/**
 * The languages language-guard can keep a session in, and how each is told apart from English.
 *
 * A language is detected one of two ways:
 * - `script`: it is written in a script other than Latin. Its characters are counted against Latin letters.
 * - `words`: it is written in Latin letters. Its function words are counted against English function words.
 */

/** How a language is told apart from English */
export type Detector =
  | { kind: 'script'; chars: RegExp }
  | { kind: 'words'; words: readonly string[] }

export type Language = {
  /** ISO 639-1 code */
  code: string
  /** The language's own name, used in prompts to the model */
  native: string
  /** Values of the `language` setting that select this language, lowercased */
  aliases: readonly string[]
  detector: Detector
  /** Injected into the next tool result when a step before a tool call was written in English */
  stepReminder: string
  /** Submitted as a prompt when the final reply of a turn was written in English */
  answerReminder: string
}

/** The English name of a language: `japanese` for `ja`. Taken from `aliases`, skipping short codes such as `ja` */
export function toEnglishName(lang: Language): string {
  return lang.aliases.find((a) => /^[a-z]{4,}$/.test(a)) ?? lang.code
}

/**
 * Common English words, used to tell English from languages that also use the Latin alphabet, such as German.
 * Words that also exist in the target language (`was` and `will` in German) are not counted; see `getWordSets` in detect.ts.
 */
export const ENGLISH_WORDS: readonly string[] = [
  'the', 'and', 'of', 'to', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'that', 'this', 'these', 'those', 'it', "it's", 'its', 'with', 'for', 'from', 'by', 'at', 'on', 'as',
  'you', 'your', 'we', 'our', 'they', 'their', 'he', 'she', 'his', 'her', 'i', "i'll", "i'm", "i've", 'me', 'my',
  'will', 'would', 'should', 'could', 'can', 'have', 'has', 'had', 'do', 'does', 'did', "don't", "doesn't", "isn't",
  'not', 'but', 'or', 'if', 'then', 'so', 'than', 'there', 'here', 'what', 'which', 'who', 'when', 'where', 'how', 'why',
  'let', "let's", 'now', 'just', 'also', 'all', 'some', 'any', 'into', 'about', 'after', 'before', 'because', 'while',
  'an', 'a', 'in', 'no', 'yes', 'need', 'check', 'look', 'see', 'run', 'still', 'only', 'both', 'each', 'other',
]

export const LANGUAGES: readonly Language[] = [
  {
    code: 'ja',
    native: '日本語',
    aliases: ['ja', 'japanese', '日本語', 'nihongo'],
    // Hiragana and katakana, then kanji. Chinese shares the kanji, which is fine: the test is only against English
    detector: { kind: 'script', chars: /[\u3040-\u30ff\u3400-\u9fff]/g },
    stepReminder: '[LANGUAGE GUARD] ツール呼び出し前の文章が英語になっていた。以降は日本語で書くこと。',
    answerReminder: '[LANGUAGE GUARD] 直前の返事が英語になっていた。作業はやり直さず、同じ内容を日本語で書き直すこと。',
  },
  {
    code: 'zh',
    native: '中文',
    aliases: ['zh', 'zh-cn', 'zh-tw', 'chinese', '中文', '简体中文', '繁體中文', '汉语', '漢語', '中国語'],
    // Chinese characters
    detector: { kind: 'script', chars: /[\u3400-\u9fff]/g },
    stepReminder: '[LANGUAGE GUARD] 工具调用前的文本是英文。从现在开始，请用中文编写。',
    answerReminder: '[LANGUAGE GUARD] 上一个回答是英文。请用中文重写相同内容，不要重新执行任务。',
  },
  {
    code: 'ko',
    native: '한국어',
    aliases: ['ko', 'korean', '한국어', '韓国語'],
    // Hangul: whole syllables, then the single letters in two blocks
    detector: { kind: 'script', chars: /[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]/g },
    stepReminder: '[LANGUAGE GUARD] 도구 호출 전의 텍스트는 영어였습니다. 지금부터는 한국어로 작성하십시오.',
    answerReminder: '[LANGUAGE GUARD] 이전 응답은 영어였습니다. 작업을 다시 수행하지 말고 같은 내용을 한국어로 다시 작성하십시오.',
  },
  {
    code: 'ru',
    native: 'русский',
    aliases: ['ru', 'russian', 'русский', 'ロシア語'],
    // Cyrillic
    detector: { kind: 'script', chars: /[\u0400-\u04ff]/g },
    stepReminder: '[LANGUAGE GUARD] Текст перед вызовом инструмента был на английском языке. Начиная с этого момента пиши на русском языке.',
    answerReminder: '[LANGUAGE GUARD] Предыдущий ответ был на английском языке. Перепиши то же самое содержание на русском языке, не выполняя работу заново.',
  },
  {
    code: 'uk',
    native: 'українська',
    aliases: ['uk', 'ukrainian', 'українська', 'ウクライナ語'],
    // Cyrillic
    detector: { kind: 'script', chars: /[\u0400-\u04ff]/g },
    stepReminder: '[LANGUAGE GUARD] Текст перед викликом інструмента був англійською мовою. Відтепер пиши українською мовою.',
    answerReminder: '[LANGUAGE GUARD] Попередня відповідь була англійською мовою. Перепиши той самий зміст українською мовою без повторного виконання роботи.',
  },
  {
    code: 'ar',
    native: 'العربية',
    aliases: ['ar', 'arabic', 'العربية', 'アラビア語'],
    // Arabic script, then its supplement
    detector: { kind: 'script', chars: /[\u0600-\u06ff\u0750-\u077f]/g },
    stepReminder: '[LANGUAGE GUARD] كان النص المكتوب قبل استدعاء الأداة باللغة الإنجليزية. من الآن فصاعدًا، اكتب باللغة العربية.',
    answerReminder: '[LANGUAGE GUARD] كان الرد السابق باللغة الإنجليزية. أعد كتابة المحتوى نفسه باللغة العربية دون إعادة تنفيذ العمل.',
  },
  {
    code: 'fa',
    native: 'فارسی',
    aliases: ['fa', 'persian', 'farsi', 'فارسی', 'ペルシア語'],
    // Arabic script, then its supplement
    detector: { kind: 'script', chars: /[\u0600-\u06ff\u0750-\u077f]/g },
    stepReminder: '[LANGUAGE GUARD] متن نوشته‌شده قبل از فراخوانی ابزار به زبان انگلیسی بود. از این پس به زبان فارسی بنویس.',
    answerReminder: '[LANGUAGE GUARD] پاسخ قبلی به زبان انگلیسی بود. بدون انجام مجدد کار، همان محتوا را به زبان فارسی بازنویسی کن.',
  },
  {
    code: 'he',
    native: 'עברית',
    aliases: ['he', 'hebrew', 'עברית', 'ヘブライ語'],
    // Hebrew script
    detector: { kind: 'script', chars: /[\u0590-\u05ff]/g },
    stepReminder: '[LANGUAGE GUARD] הטקסט שנכתב לפני קריאת הכלי היה באנגלית. מעכשיו כתוב בעברית.',
    answerReminder: '[LANGUAGE GUARD] התשובה הקודמת הייתה באנגלית. שכתב את אותו התוכן בעברית, מבלי לבצע את העבודה מחדש.',
  },
  {
    code: 'th',
    native: 'ไทย',
    aliases: ['th', 'thai', 'ไทย', 'ภาษาไทย', 'タイ語'],
    // Thai script
    detector: { kind: 'script', chars: /[\u0e00-\u0e7f]/g },
    stepReminder: '[LANGUAGE GUARD] ข้อความก่อนการเรียกใช้เครื่องมือเป็นภาษาอังกฤษ จากนี้ไปให้เขียนเป็นภาษาไทย',
    answerReminder: '[LANGUAGE GUARD] คำตอบก่อนหน้านี้เป็นภาษาอังกฤษ ให้เขียนเนื้อหาเดิมซ้ำเป็นภาษาไทยโดยไม่ต้องเริ่มทำงานใหม่',
  },
  {
    code: 'hi',
    native: 'हिन्दी',
    aliases: ['hi', 'hindi', 'हिन्दी', 'हिंदी', 'ヒンディー語'],
    // Devanagari
    detector: { kind: 'script', chars: /[\u0900-\u097f]/g },
    stepReminder: '[LANGUAGE GUARD] टूल कॉल से पहले का टेक्स्ट अंग्रेज़ी में था। अब से हिंदी में लिखें।',
    answerReminder: '[LANGUAGE GUARD] पिछला उत्तर अंग्रेज़ी में था। कार्य को दोबारा किए बिना उसी सामग्री को हिंदी में पुनः लिखें।',
  },
  {
    code: 'el',
    native: 'Ελληνικά',
    aliases: ['el', 'greek', 'ελληνικά', 'ギリシャ語'],
    // Greek, then the accented letters of older spelling
    detector: { kind: 'script', chars: /[\u0370-\u03ff\u1f00-\u1fff]/g },
    stepReminder: '[LANGUAGE GUARD] Το κείμενο πριν από την κλήση εργαλείου ήταν στα αγγλικά. Από εδώ και στο εξής γράφε στα ελληνικά.',
    answerReminder: '[LANGUAGE GUARD] Η προηγούμενη απάντηση ήταν στα αγγλικά. Ξαναγράψε το ίδιο περιεχόμενο στα ελληνικά χωρίς να επαναλάβεις την εργασία.',
  },
  {
    code: 'de',
    native: 'Deutsch',
    aliases: ['de', 'german', 'deutsch', 'ドイツ語'],
    detector: {
      kind: 'words',
      words: [
        'der', 'die', 'das', 'den', 'dem', 'des', 'und', 'ist', 'sind', 'war', 'nicht', 'ich', 'du', 'wir', 'sie', 'es',
        'ein', 'eine', 'einen', 'einem', 'einer', 'zu', 'mit', 'auf', 'für', 'von', 'im', 'in', 'an', 'am', 'auch', 'als',
        'aber', 'oder', 'wenn', 'dass', 'noch', 'nur', 'jetzt', 'hier', 'dann', 'so', 'was', 'wie', 'wird', 'werden',
        'kann', 'muss', 'habe', 'hat', 'haben', 'bei', 'nach', 'aus', 'diese', 'dieser', 'dieses', 'ob', 'schon', 'mal',
        'also', 'will', 'man', 'mich', 'mir', 'uns', 'ihr', 'kein', 'keine', 'sich', 'zum', 'zur', 'über', 'um',
      ],
    },
    stepReminder: '[LANGUAGE GUARD] Der Text vor dem Toolaufruf war auf Englisch. Schreibe ab jetzt auf Deutsch.',
    answerReminder: '[LANGUAGE GUARD] Die vorherige Antwort war auf Englisch. Verfasse denselben Inhalt noch einmal auf Deutsch, ohne die Arbeit erneut auszuführen.',
  },
  {
    code: 'fr',
    native: 'français',
    aliases: ['fr', 'french', 'français', 'francais', 'フランス語'],
    detector: {
      kind: 'words',
      words: [
        'le', 'la', 'les', 'un', 'une', 'des', 'du', 'de', 'et', 'est', 'sont', 'pas', 'ne', 'je', 'tu', 'il', 'elle',
        'nous', 'vous', 'ils', 'on', 'ce', 'cette', 'ces', 'que', 'qui', 'dans', 'pour', 'avec', 'sur', 'par', 'au', 'aux',
        'mais', 'ou', 'si', 'plus', 'tout', 'tous', 'fait', 'faire', 'peut', 'dois', 'vais', 'va', 'été', 'être', 'avoir',
        'ai', 'as', 'a', 'mon', 'ma', 'mes', 'ton', 'votre', 'vos', 'leur', 'me', 'te', 'se', 'en', 'y', 'aussi', 'donc',
        "c'est", "j'ai", "n'est", "qu'il", "d'abord", 'maintenant', 'ici', 'encore', 'déjà',
      ],
    },
    stepReminder: "[LANGUAGE GUARD] Le texte précédant l'appel d'outil était en anglais. À partir de maintenant, écris en français.",
    answerReminder: '[LANGUAGE GUARD] La réponse précédente était en anglais. Réécris le même contenu en français, sans refaire le travail.',
  },
  {
    code: 'es',
    native: 'español',
    aliases: ['es', 'spanish', 'español', 'espanol', 'castellano', 'スペイン語'],
    detector: {
      kind: 'words',
      words: [
        'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'es', 'son', 'está', 'están', 'no', 'que', 'de', 'del',
        'en', 'por', 'para', 'con', 'sin', 'se', 'lo', 'le', 'les', 'me', 'te', 'nos', 'mi', 'tu', 'su', 'sus', 'yo',
        'pero', 'o', 'si', 'como', 'más', 'muy', 'ya', 'ahora', 'aquí', 'también', 'esto', 'este', 'esta', 'eso', 'ese',
        'hay', 'ha', 'he', 'hemos', 'voy', 'vamos', 'puedo', 'puede', 'hacer', 'cuando', 'donde', 'porque', 'todo', 'todos',
        'al', 'a', 'fue', 'ser', 'sea', 'entonces', 'aún', 'todavía',
      ],
    },
    stepReminder: '[LANGUAGE GUARD] El texto anterior a la llamada de herramienta estaba en inglés. A partir de ahora, escribe en español.',
    answerReminder: '[LANGUAGE GUARD] La respuesta anterior estaba en inglés. Reescribe el mismo contenido en español, sin rehacer el trabajo.',
  },
  {
    code: 'pt',
    native: 'português',
    aliases: ['pt', 'pt-br', 'portuguese', 'português', 'portugues', 'ポルトガル語'],
    detector: {
      kind: 'words',
      words: [
        'o', 'a', 'os', 'as', 'um', 'uma', 'uns', 'umas', 'e', 'é', 'são', 'está', 'estão', 'não', 'que', 'de', 'do', 'da',
        'dos', 'das', 'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'com', 'sem', 'se', 'eu', 'você', 'nós', 'ele', 'ela',
        'mas', 'ou', 'como', 'mais', 'muito', 'já', 'agora', 'aqui', 'também', 'isso', 'isto', 'esse', 'este', 'esta',
        'essa', 'há', 'tem', 'vou', 'vamos', 'posso', 'pode', 'fazer', 'quando', 'onde', 'porque', 'tudo', 'todos', 'ao',
        'foi', 'ser', 'seja', 'então', 'ainda', 'meu', 'minha', 'seu', 'sua',
      ],
    },
    stepReminder: '[LANGUAGE GUARD] O texto antes da chamada de ferramenta estava em inglês. A partir de agora, escreva em português.',
    answerReminder: '[LANGUAGE GUARD] A resposta anterior estava em inglês. Reescreva o mesmo conteúdo em português, sem refazer o trabalho.',
  },
  {
    code: 'it',
    native: 'italiano',
    aliases: ['it', 'italian', 'italiano', 'イタリア語'],
    detector: {
      kind: 'words',
      words: [
        'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'e', 'è', 'sono', 'non', 'che', 'di', 'del', 'della', 'dei',
        'in', 'nel', 'nella', 'per', 'con', 'su', 'da', 'dal', 'si', 'mi', 'ti', 'ci', 'vi', 'io', 'tu', 'lui', 'lei',
        'noi', 'voi', 'ma', 'o', 'se', 'come', 'più', 'molto', 'già', 'ora', 'adesso', 'qui', 'anche', 'questo', 'questa',
        'quello', 'quella', 'ho', 'ha', 'abbiamo', 'vado', 'posso', 'può', 'fare', 'quando', 'dove', 'perché', 'tutto',
        'tutti', 'al', 'alla', 'a', 'stato', 'essere', 'poi', 'ancora', 'mio', 'suo',
      ],
    },
    stepReminder: "[LANGUAGE GUARD] Il testo prima della chiamata allo strumento era in inglese. D'ora in poi scrivi in italiano.",
    answerReminder: '[LANGUAGE GUARD] La risposta precedente era in inglese. Riscrivi lo stesso contenuto in italiano, senza rifare il lavoro.',
  },
]
