import { describe, expect, test } from 'claude-code/testing'
import { isEnglish, isSettled, extractProse, resolveLanguage, takeParagraphs, buildTranslatePrompt } from '../hooks/detect'
import { LANGUAGES, type Language } from '../hooks/languages'

function lang(code: string): Language {
  const l = LANGUAGES.find((x) => x.code === code)
  if (!l) throw new Error(`no language ${code}`)
  return l
}

// English replies a session may drift into, from a one-line step before a tool call to a full answer
const ENGLISH = [
  "Let me check the file first.",
  "Now I'll run the tests to see if the fix works.",
  "The build failed because the `config.json` path is wrong. I'll fix it and run it again.",
  "I found the issue. The parser reads the header before the body is loaded, so the length is zero. Here is the fix:\n\n```ts\nconst len = body.length\n```\n\nThis should resolve the error you were seeing.",
  "All tests pass now. I updated `src/parser.ts` and added a test for the empty input case.",
  "Done. The README now explains how to install the plugin from the marketplace.",
]

// Replies in each Latin-script language, with English identifiers, error text and product names mixed in as a real session has them
const NATIVE: Record<string, string[]> = {
  de: [
    "Ich schaue mir zuerst die Datei an.",
    "Jetzt starte ich die Tests, um zu sehen, ob der Fix funktioniert.",
    "Der Build ist fehlgeschlagen, weil der Pfad zu `config.json` falsch ist. Ich korrigiere ihn und starte den Build noch einmal.",
    "Ich habe das Problem gefunden. Der Parser liest den Header, bevor der Body geladen ist, deshalb ist die Länge null. Die Fehlermeldung lautet \"Cannot read properties of undefined\". Hier ist die Korrektur.",
    "Alle Tests laufen jetzt durch. Ich habe `src/parser.ts` geändert und einen Test für den Fall mit leerer Eingabe hinzugefügt.",
    "Fertig. Die README erklärt jetzt, wie man das Plugin aus dem Marketplace installiert.",
  ],
  fr: [
    "Je regarde d'abord le fichier.",
    "Maintenant je lance les tests pour voir si la correction fonctionne.",
    "Le build a échoué parce que le chemin vers `config.json` est faux. Je le corrige et je relance le build.",
    "J'ai trouvé le problème. Le parser lit le header avant que le body soit chargé, donc la longueur est nulle. Le message d'erreur est \"Cannot read properties of undefined\". Voici la correction.",
    "Tous les tests passent maintenant. J'ai modifié `src/parser.ts` et ajouté un test pour le cas d'une entrée vide.",
    "C'est fait. Le README explique maintenant comment installer le plugin depuis le marketplace.",
  ],
  es: [
    "Primero voy a revisar el archivo.",
    "Ahora ejecuto los tests para ver si la corrección funciona.",
    "El build falló porque la ruta a `config.json` es incorrecta. La corrijo y vuelvo a ejecutar el build.",
    "Encontré el problema. El parser lee el header antes de que el body esté cargado, por eso la longitud es cero. El mensaje de error es \"Cannot read properties of undefined\". Aquí está la corrección.",
    "Ahora pasan todos los tests. Modifiqué `src/parser.ts` y añadí un test para el caso de entrada vacía.",
    "Listo. El README ahora explica cómo instalar el plugin desde el marketplace.",
  ],
  pt: [
    "Primeiro vou verificar o arquivo.",
    "Agora vou rodar os testes para ver se a correção funciona.",
    "O build falhou porque o caminho para `config.json` está errado. Vou corrigir e rodar o build de novo.",
    "Encontrei o problema. O parser lê o header antes de o body ser carregado, por isso o tamanho é zero. A mensagem de erro é \"Cannot read properties of undefined\". Aqui está a correção.",
    "Agora todos os testes passam. Alterei `src/parser.ts` e adicionei um teste para o caso de entrada vazia.",
    "Pronto. O README agora explica como instalar o plugin a partir do marketplace.",
  ],
  it: [
    "Prima controllo il file.",
    "Ora eseguo i test per vedere se la correzione funziona.",
    "La build è fallita perché il percorso di `config.json` è sbagliato. Lo correggo e rilancio la build.",
    "Ho trovato il problema. Il parser legge l'header prima che il body sia caricato, quindi la lunghezza è zero. Il messaggio di errore è \"Cannot read properties of undefined\". Ecco la correzione.",
    "Ora tutti i test passano. Ho modificato `src/parser.ts` e aggiunto un test per il caso di input vuoto.",
    "Fatto. Il README ora spiega come installare il plugin dal marketplace.",
  ],
}

// Replies in each non-Latin-script language, with English identifiers mixed in
const SCRIPT_NATIVE: Record<string, string> = {
  ja: '`config.json` のパスが間違っていたので build が失敗した。直してもう一度 build する。エラーは "Cannot read properties of undefined" だった。',
  zh: '构建失败是因为 `config.json` 的路径不对。我修正后重新运行 build。错误信息是 "Cannot read properties of undefined"。',
  ko: '`config.json` 경로가 잘못되어 build가 실패했습니다. 경로를 고치고 build를 다시 실행하겠습니다. 오류 메시지는 "Cannot read properties of undefined"였습니다.',
  ru: 'Сборка упала, потому что путь к `config.json` неверный. Я исправлю его и запущу build ещё раз. Ошибка: "Cannot read properties of undefined".',
  ar: 'فشل البناء لأن مسار `config.json` غير صحيح. سأصلحه وأعيد تشغيل build. رسالة الخطأ هي "Cannot read properties of undefined".',
  he: 'הבנייה נכשלה כי הנתיב ל-`config.json` שגוי. אתקן אותו ואריץ שוב את ה-build. הודעת השגיאה היא "Cannot read properties of undefined".',
  th: 'การ build ล้มเหลวเพราะพาธของ `config.json` ไม่ถูกต้อง ฉันจะแก้ไขแล้วรัน build อีกครั้ง ข้อความผิดพลาดคือ "Cannot read properties of undefined"',
  hi: 'बिल्ड विफल हो गया क्योंकि `config.json` का पथ गलत है। मैं इसे ठीक करके build फिर से चलाऊँगा। त्रुटि संदेश "Cannot read properties of undefined" है।',
  el: 'Το build απέτυχε επειδή η διαδρομή του `config.json` είναι λάθος. Θα τη διορθώσω και θα ξανατρέξω το build. Το μήνυμα σφάλματος είναι "Cannot read properties of undefined".',
}

describe('resolveLanguage', () => {
  test('reads the setting by code, English name and native name, in any case', async () => {
    expect(resolveLanguage('japanese')?.code).toBe('ja')
    expect(resolveLanguage('日本語')?.code).toBe('ja')
    expect(resolveLanguage(' Deutsch ')?.code).toBe('de')
    expect(resolveLanguage('KO')?.code).toBe('ko')
  })

  test('answers null for English, an empty value and a language not listed', async () => {
    expect(resolveLanguage('english')).toBe(null)
    expect(resolveLanguage('')).toBe(null)
    expect(resolveLanguage(undefined)).toBe(null)
    expect(resolveLanguage('klingon')).toBe(null)
  })
})

describe('Latin-script languages', () => {
  for (const code of Object.keys(NATIVE)) {
    test(`${code}: English replies count as English`, async () => {
      for (const text of ENGLISH) expect([text, isEnglish(text, lang(code))]).toEqual([text, true])
    })
    test(`${code}: replies in the language do not count as English`, async () => {
      for (const text of NATIVE[code]!) expect([text, isEnglish(text, lang(code))]).toEqual([text, false])
    })
    test(`${code}: a full reply in the language settles`, async () => {
      expect(isSettled(NATIVE[code]!.slice(2).join(' '), lang(code))).toBe(true)
    })
  }
})

describe('non-Latin-script languages', () => {
  for (const code of Object.keys(SCRIPT_NATIVE)) {
    test(`${code}: English replies count as English`, async () => {
      for (const text of ENGLISH.slice(1)) expect([text, isEnglish(text, lang(code))]).toEqual([text, true])
    })
    test(`${code}: a reply in the language with English mixed in does not count as English, and settles`, async () => {
      expect(isEnglish(SCRIPT_NATIVE[code]!,lang(code))).toBe(false)
      expect(isSettled(SCRIPT_NATIVE[code]!,lang(code))).toBe(true)
    })
  }
})

describe('names in a non-Latin-script language', () => {
  test('a sentence made mostly of names does not count as English', async () => {
    for (const text of [
      'UserProfileAndSettingsFunction を直しました。',
      'UserProfileAndSettingsFunction です。',
      'user_profile_settings と MAX_RETRY_COUNT を確認します。',
      'README、CHANGELOG を更新。',
      '## Google AI Pro で増える Gemini',
      'PR #14 を merge commit で merge する。',
    ]) expect([text, isEnglish(text, lang('ja'))]).toEqual([text, false])
    expect(isEnglish('HttpRequestMessageHandler를 고쳤습니다.', lang('ko'))).toBe(false)
    expect(isEnglish('已修复 HttpRequestMessageHandler。', lang('zh'))).toBe(false)
  })

  test('names and links alone do not count as English', async () => {
    for (const text of ['UserProfileAndSettingsFunction', '- [Output styles - Claude Code Docs](https://example.com/a)']) {
      expect([text, isEnglish(text, lang('ja'))]).toEqual([text, false])
    }
  })

  test('an English sentence with names or a quote in the language still counts as English', async () => {
    for (const text of [
      'Now NutritionEstimateMarkdownBuilder.',
      'I fixed UserProfileAndSettingsFunction and the tests pass.',
      "Meanwhile check the issue's 完了条件 and the source comment.",
      'Rendering finished successfully.',
      'Now the 設計原則 note.',
    ]) expect([text, isEnglish(text, lang('ja'))]).toEqual([text, true])
    expect(isEnglish('Now the 설계 원칙 note.', lang('ko'))).toBe(true)
    expect(isEnglish('Now the 设计原则 note.', lang('zh'))).toBe(true)
  })

  test('a sentence in the language with an English quote does not count as English', async () => {
    expect(isEnglish('確認画面には "Do you want to add a new file to the list?" と出るので、そのまま Yes を選んでください。', lang('ja'))).toBe(false)
  })
})

describe('extractProse', () => {
  test('drops code, link targets, URLs and paths', async () => {
    const text = 'See [docs](https://example.com/a) and `npm run build`, then /usr/local/bin and C:\\Users\\x.\n```\ncode here\n```'
    expect(extractProse(text).match(/[A-Za-z]+/g)).toEqual(['See', 'docs', 'and', 'then', 'and'])
  })

  test('a reply that is only a command and a path is not English', async () => {
    expect(isEnglish('`git status` → `C:/Users/x/repo`', lang('ja'))).toBe(false)
  })
})

describe('buildTranslatePrompt', () => {
  test('takes the tone from the replies, and from the settings only while there are none', async () => {
    const withReplies = buildTranslatePrompt(lang('ja'), ['直したよ！'], 'SETTINGS')
    expect(withReplies).toContain('直したよ！')
    expect(withReplies).not.toContain('SETTINGS')
    expect(buildTranslatePrompt(lang('ja'), [], 'SETTINGS')).toContain('SETTINGS')
    expect(buildTranslatePrompt(lang('ja'), [])).not.toContain('<settings>')
  })
})

describe('takeParagraphs', () => {
  test('splits at a blank line past the minimum, and not inside a code fence', async () => {
    expect(takeParagraphs('one\n\ntwo\n\nthr', 1)).toEqual({ head: 'one\n\n', rest: 'two\n\nthr' })
    expect(takeParagraphs('```\na\n\nb\n```\n\nc', 1)).toEqual({ head: '```\na\n\nb\n```\n\n', rest: 'c' })
    expect(takeParagraphs('short\n\nrest', 100)).toEqual({ head: '', rest: 'short\n\nrest' })
  })
})
