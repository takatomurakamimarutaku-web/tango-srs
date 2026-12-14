// ヨコンのセリフ集(第2版、2026-12-14)。場面ごとに複数の案を持ち、日替わり・ランダムで出す。
// fr = 先頭に出すフランス語の口ぐせ(画面の言語によらず同じ)、ja = 日本語の画面の文、frText = フランス語の画面の文。
// ヨコンは「となりで一緒に勉強している相棒」。状態の説明は画面にまかせ、ひとこと感想を言う。責めない・説教しない。
import type { MascotScene } from '../core/mascot';
import { pickIndex } from '../core/mascot';
import { getLang } from './index';

type Line = { fr: string; ja: string; frText: string };

export const MASCOT_LINES: Record<MascotScene, readonly Line[]> = {
  greetMorning: [
    { fr: 'Bonjour !', ja: 'おはよう。ぼくはまだ半分ねてる', frText: 'Je dors encore à moitié…' },
    { fr: 'Bonjour !', ja: '朝のうちにやっちゃう?えらいなあ', frText: 'Tu révises dès le matin ? Chapeau.' },
    { fr: 'Ça va ?', ja: '朝ごはん食べた?ぼくはお揚げ', frText: 'Tu as déjeuné ? Moi, du tofu frit.' },
  ],
  greetDay: [
    { fr: 'Salut !', ja: 'お、来たね。待ってたよ', frText: 'Ah, te voilà. Je t\'attendais.' },
    { fr: 'Coucou !', ja: 'ちょうどひまだったんだ。やろうか', frText: 'Je m\'ennuyais justement. On s\'y met ?' },
    { fr: 'Salut !', ja: 'ひと息つくついでに、ちょっとだけ', frText: 'Une petite pause… et quelques mots ?' },
  ],
  greetNight: [
    { fr: 'Bonsoir !', ja: '今日もおつかれさま。少しだけやる?', frText: 'Bonne fin de journée. On en fait un peu ?' },
    { fr: 'Bonsoir !', ja: '寝る前のひと仕事だね', frText: 'Un petit effort avant de dormir.' },
    { fr: 'Bonsoir !', ja: '提灯つけて待ってたよ', frText: 'J\'ai allumé ma lanterne en t\'attendant.' },
  ],
  due: [
    { fr: 'C\'est parti !', ja: '今日は{count}語。さくっといこう', frText: '{count} mots aujourd\'hui. On fait ça vite.' },
    { fr: 'On y va ?', ja: '{count}語が待ってるよ。ぼくも待ってた', frText: '{count} mots t\'attendent. Moi aussi.' },
    { fr: 'Allez !', ja: '{count}語か。お茶がさめる前に終わるね', frText: '{count} mots ? Fini avant que le thé refroidisse.' },
  ],
  dueMany: [
    { fr: 'Oh là là !', ja: '{count}語たまってる。まあ、ぼちぼちいこう', frText: '{count} mots en retard. Bon, on y va tranquille.' },
    { fr: 'Pas de souci !', ja: '{count}語あるけど、今日は今日の分だけ', frText: 'Il y en a {count}, mais on fait juste la part du jour.' },
    { fr: 'Doucement !', ja: 'たまるよね、わかる。ひとつずつ片づけよう', frText: 'Ça s\'accumule, je sais. Un par un.' },
  ],
  done: [
    { fr: 'Bravo !', ja: '今日の分おしまい。お茶にしよう', frText: 'C\'est fini pour aujourd\'hui. L\'heure du thé.' },
    { fr: 'Bien joué !', ja: '全部終わったね。あとはのんびり', frText: 'Tout est fait. Maintenant, on se détend.' },
    { fr: 'C\'est fait !', ja: 'おつかれさま。また明日ね', frText: 'Bien travaillé. À demain.' },
  ],
  limit: [
    { fr: 'Ça suffit !', ja: '今日は{limit}語やった。もう十分だよ', frText: '{limit} mots aujourd\'hui. C\'est bien assez.' },
    { fr: 'À demain !', ja: '{limit}語でおしまい。続きは明日のお楽しみ', frText: 'On s\'arrête à {limit} mots. La suite demain.' },
    { fr: 'Stop !', ja: '{limit}語に届いたよ。やりすぎは続かないからね', frText: '{limit} mots, on s\'arrête. Trop, ça ne dure pas.' },
  ],
  comeback: [
    { fr: 'Te revoilà !', ja: '{days}日ぶり!ぼく、ちょっと寝てた', frText: '{days} jours ! J\'ai fait une petite sieste.' },
    { fr: 'Coucou !', ja: 'おかえり。{days}日くらい、どうってことないよ', frText: 'Te revoilà. {days} jours, ce n\'est rien.' },
    { fr: 'Ah, salut !', ja: '{days}日ぶりだね。忘れた分はまた覚えればいい', frText: 'Ça fait {days} jours. Ce qu\'on oublie, on le réapprend.' },
  ],
  streak: [
    { fr: 'Génial !', ja: '{days}日連続。しっぽがふくらむよ', frText: '{days} jours de suite. J\'en remue la queue.' },
    { fr: 'Chapeau !', ja: '{days}日続いてる。なかなかできないことだよ', frText: '{days} jours d\'affilée. Ce n\'est pas donné à tout le monde.' },
    { fr: 'Continue !', ja: '{days}日目。もう習慣って言っていいね', frText: 'Jour {days}. On peut appeler ça une habitude.' },
  ],
  drum: [
    { fr: 'Alors…', ja: 'ドゥルルル…', frText: 'Roulement de tambour…' },
    { fr: 'Suspense…', ja: 'ドコドコドコ…', frText: 'Suspense…' },
    { fr: 'Voyons voir…', ja: 'さあ、どうかな…ドン!', frText: 'Alors, alors…' },
  ],
  resultPerfect: [
    { fr: 'Parfait !', ja: '全問正解。言うことなし!', frText: 'Tout juste. Rien à redire !' },
    { fr: 'Incroyable !', ja: '全部合ってる。ぼくより上手だよ', frText: 'Sans faute. Tu me dépasses.' },
    { fr: 'Chapeau !', ja: '満点!今日はいい日だね', frText: 'Un sans-faute ! Belle journée.' },
  ],
  resultGood: [
    { fr: 'Très bien !', ja: 'いいね。ほとんど覚えてるよ', frText: 'Très bien. Tu les connais presque tous.' },
    { fr: 'Bien joué !', ja: 'あとちょっとで満点だった。おしい', frText: 'Presque parfait. Il s\'en est fallu de peu.' },
    { fr: 'Super !', ja: 'この調子。まちがえた分はまた出すね', frText: 'Continue comme ça. Les autres reviendront.' },
  ],
  resultOk: [
    { fr: 'Pas mal !', ja: '半分は越えたよ。悪くない', frText: 'Plus de la moitié. Pas mal du tout.' },
    { fr: 'Ça avance !', ja: 'まちがえた単語は、また出すから大丈夫', frText: 'Les mots ratés reviendront, ne t\'en fais pas.' },
    { fr: 'Courage !', ja: '忘れるのもふつう。そのための復習だからね', frText: 'Oublier, c\'est normal. On révise pour ça.' },
  ],
  resultLow: [
    { fr: 'Pas de souci !', ja: '今日は手ごわかったね。そういう日もある', frText: 'C\'était coriace aujourd\'hui. Ça arrive.' },
    { fr: 'Ça ira !', ja: 'ぼくもよく忘れるよ。明日またやろう', frText: 'Moi aussi, j\'oublie souvent. On réessaie demain.' },
    { fr: 'Allez !', ja: 'まちがえた分だけ、次は覚えやすいんだって', frText: 'On retient mieux ce qu\'on a raté, paraît-il.' },
  ],
  mastered: [
    { fr: 'Félicitations !', ja: '{count}語、卒業!もうきみのものだよ', frText: '{count} mots acquis ! Ils sont à toi.' },
    { fr: 'Ça y est !', ja: '{count}語おぼえきった。お祝いしよう', frText: '{count} mots maîtrisés. Ça se fête.' },
    { fr: 'Bravo !', ja: '{count}語が頭に住みついたね', frText: '{count} mots se sont installés dans ta tête.' },
  ],
  milestone: [
    { fr: 'Quel progrès !', ja: '合計{total}語。けっこうな数だよ、これ', frText: '{total} mots en tout. Ça commence à compter.' },
    { fr: 'Chapeau !', ja: '{total}語に届いた。パリで困らない日も近い', frText: '{total} mots. Bientôt à l\'aise à Paris.' },
    { fr: 'Incroyable !', ja: '{total}語!最初のころを思い出してみて', frText: '{total} mots ! Souviens-toi de tes débuts.' },
  ],
  hint: [
    { fr: 'Un indice ?', ja: '困ったら「ヒント」。文字数だけこっそり教えるよ', frText: 'Un trou de mémoire ? « Indice » te souffle le nombre de lettres.' },
  ],
  wordAdded: [
    { fr: 'C\'est noté !', ja: 'たしかに預かったよ。あとで出すね', frText: 'Bien reçu. Je te le ressortirai.' },
    { fr: 'Merci !', ja: '新しい単語だ。ぼくも一緒に覚える', frText: 'Un nouveau mot. Je l\'apprends avec toi.' },
    { fr: 'Voilà !', ja: '単語帳に入れておいたよ', frText: 'Je l\'ai rangé dans ton carnet.' },
  ],
  backupDone: [
    { fr: 'Ouf !', ja: '書き出せた。これでひと安心', frText: 'C\'est exporté. Me voilà rassuré.' },
    { fr: 'Merci !', ja: 'ありがとう。なくなったら悲しいからね', frText: 'Merci. Ce serait triste de tout perdre.' },
    { fr: 'C\'est fait !', ja: '保存できたよ。ファイルはなくさないでね', frText: 'C\'est sauvegardé. Ne perds pas le fichier.' },
  ],
  backupRemind: [
    { fr: 'Dis…', ja: 'ねえ、そろそろ書き出しておかない?', frText: 'Dis, on ferait une sauvegarde ?' },
    { fr: 'Au cas où !', ja: '消えたら泣いちゃうから、念のため保存を', frText: 'Je pleurerais si tout disparaissait. On sauvegarde ?' },
    { fr: 'Petit rappel !', ja: '前の書き出しから、だいぶたってるよ', frText: 'Ça fait un moment depuis la dernière sauvegarde.' },
  ],
};

/** 場面のセリフを1つ選ぶ。seed が同じなら同じ案(ホームは日付、結果発表などは乱数を渡す)。戻り値は [口ぐせ, 文]。 */
export function mascotSay(scene: MascotScene, seed: number, params?: Record<string, string | number>): [string, string] {
  const lines = MASCOT_LINES[scene];
  const line = lines[pickIndex(lines.length, seed)];
  let text = getLang() === 'fr' ? line.frText : line.ja;
  if (params) for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
  return [line.fr, text];
}
