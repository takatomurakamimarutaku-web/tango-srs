// ヨコンのセリフ集(第2版、2026-12-14)。場面ごとに複数の案を持ち、日替わり・ランダムで出す。
// fr = 先頭に出すフランス語の口ぐせ(画面の言語によらず同じ)、ja = 日本語の画面の文、frText = フランス語の画面の文、en = 英語の画面の文。
// ヨコンは「となりで一緒に勉強している相棒」。状態の説明は画面にまかせ、ひとこと感想を言う。責めない・説教しない。
import type { MascotScene } from '../core/mascot';
import { pickIndex } from '../core/mascot';
import { getLang } from './index';

type Line = { fr: string; ja: string; frText: string; en: string };

export const MASCOT_LINES: Record<MascotScene, readonly Line[]> = {
  greetMorning: [
    { fr: 'Bonjour !', ja: 'おはよう。ぼくはまだ半分ねてる', frText: 'Je dors encore à moitié…', en: 'Morning. I\'m still half asleep…' },
    { fr: 'Bonjour !', ja: '朝のうちにやっちゃう?えらいなあ', frText: 'Tu révises dès le matin ? Chapeau.', en: 'Studying first thing? Impressive.' },
    { fr: 'Ça va ?', ja: '朝ごはん食べた?ぼくはお揚げ', frText: 'Tu as déjeuné ? Moi, du tofu frit.', en: 'Had breakfast? I had fried tofu.' },
  ],
  greetDay: [
    { fr: 'Salut !', ja: 'お、来たね。待ってたよ', frText: 'Ah, te voilà. Je t\'attendais.', en: 'Oh, you\'re here. I was waiting.' },
    { fr: 'Coucou !', ja: 'ちょうどひまだったんだ。やろうか', frText: 'Je m\'ennuyais justement. On s\'y met ?', en: 'I was getting bored anyway. Shall we?' },
    { fr: 'Salut !', ja: 'ひと息つくついでに、ちょっとだけ', frText: 'Une petite pause… et quelques mots ?', en: 'Taking a breather? Let\'s do a few.' },
  ],
  greetNight: [
    { fr: 'Bonsoir !', ja: '今日もおつかれさま。少しだけやる?', frText: 'Bonne fin de journée. On en fait un peu ?', en: 'Long day, huh. Just a few?' },
    { fr: 'Bonsoir !', ja: '寝る前のひと仕事だね', frText: 'Un petit effort avant de dormir.', en: 'One small job before bed.' },
    { fr: 'Bonsoir !', ja: '提灯つけて待ってたよ', frText: 'J\'ai allumé ma lanterne en t\'attendant.', en: 'I lit my lantern and waited for you.' },
  ],
  due: [
    { fr: 'C\'est parti !', ja: '今日は{count}語。さくっといこう', frText: '{count} mots aujourd\'hui. On fait ça vite.', en: '{count} words today. Quick and easy.' },
    { fr: 'On y va ?', ja: '{count}語が待ってるよ。ぼくも待ってた', frText: '{count} mots t\'attendent. Moi aussi.', en: '{count} words are waiting. So was I.' },
    { fr: 'Allez !', ja: '{count}語か。お茶がさめる前に終わるね', frText: '{count} mots ? Fini avant que le thé refroidisse.', en: '{count} words? Done before the tea gets cold.' },
  ],
  dueMany: [
    { fr: 'Oh là là !', ja: '{count}語たまってる。まあ、ぼちぼちいこう', frText: '{count} mots en retard. Bon, on y va tranquille.', en: '{count} words piled up. Eh, nice and easy.' },
    { fr: 'Pas de souci !', ja: '{count}語あるけど、今日は今日の分だけ', frText: 'Il y en a {count}, mais on fait juste la part du jour.', en: 'There are {count}, but just today\'s share.' },
    { fr: 'Doucement !', ja: 'たまるよね、わかる。ひとつずつ片づけよう', frText: 'Ça s\'accumule, je sais. Un par un.', en: 'They pile up, I get it. One at a time.' },
  ],
  done: [
    { fr: 'Bravo !', ja: '今日の分おしまい。お茶にしよう', frText: 'C\'est fini pour aujourd\'hui. L\'heure du thé.', en: 'All done for today. Tea time.' },
    { fr: 'Bien joué !', ja: '全部終わったね。あとはのんびり', frText: 'Tout est fait. Maintenant, on se détend.', en: 'Everything\'s done. Time to relax.' },
    { fr: 'C\'est fait !', ja: 'おつかれさま。また明日ね', frText: 'Bien travaillé. À demain.', en: 'Good work. See you tomorrow.' },
  ],
  limit: [
    { fr: 'Ça suffit !', ja: '今日は{limit}語やった。もう十分だよ', frText: '{limit} mots aujourd\'hui. C\'est bien assez.', en: '{limit} words today. That\'s plenty.' },
    { fr: 'À demain !', ja: '{limit}語でおしまい。続きは明日のお楽しみ', frText: 'On s\'arrête à {limit} mots. La suite demain.', en: 'We stop at {limit} words. More tomorrow.' },
    { fr: 'Stop !', ja: '{limit}語に届いたよ。やりすぎは続かないからね', frText: '{limit} mots, on s\'arrête. Trop, ça ne dure pas.', en: '{limit} words, that\'s the limit. Overdoing it never lasts.' },
  ],
  comeback: [
    { fr: 'Te revoilà !', ja: '{days}日ぶり!ぼく、ちょっと寝てた', frText: '{days} jours ! J\'ai fait une petite sieste.', en: '{days} days! I was taking a nap.' },
    { fr: 'Coucou !', ja: 'おかえり。{days}日くらい、どうってことないよ', frText: 'Te revoilà. {days} jours, ce n\'est rien.', en: 'Welcome back. {days} days is no big deal.' },
    { fr: 'Ah, salut !', ja: '{days}日ぶりだね。忘れた分はまた覚えればいい', frText: 'Ça fait {days} jours. Ce qu\'on oublie, on le réapprend.', en: 'It\'s been {days} days. What you forget, you relearn.' },
  ],
  streak: [
    { fr: 'Génial !', ja: '{days}日連続。しっぽがふくらむよ', frText: '{days} jours de suite. J\'en remue la queue.', en: '{days} days in a row. My tail\'s all fluffed up.' },
    { fr: 'Chapeau !', ja: '{days}日続いてる。なかなかできないことだよ', frText: '{days} jours d\'affilée. Ce n\'est pas donné à tout le monde.', en: '{days} days straight. Not everyone can do that.' },
    { fr: 'Continue !', ja: '{days}日目。もう習慣って言っていいね', frText: 'Jour {days}. On peut appeler ça une habitude.', en: 'Day {days}. I\'d call that a habit now.' },
  ],
  drum: [
    { fr: 'Alors…', ja: 'ドゥルルル…', frText: 'Roulement de tambour…', en: 'Drumroll…' },
    { fr: 'Suspense…', ja: 'ドコドコドコ…', frText: 'Suspense…', en: 'Ba-dum ba-dum…' },
    { fr: 'Voyons voir…', ja: 'さあ、どうかな…ドン!', frText: 'Alors, alors…', en: 'Let\'s see… ta-da!' },
  ],
  resultPerfect: [
    { fr: 'Parfait !', ja: '全問正解。言うことなし!', frText: 'Tout juste. Rien à redire !', en: 'All correct. Nothing to add!' },
    { fr: 'Incroyable !', ja: '全部合ってる。ぼくより上手だよ', frText: 'Sans faute. Tu me dépasses.', en: 'Every one right. You\'re better than me.' },
    { fr: 'Chapeau !', ja: '満点!今日はいい日だね', frText: 'Un sans-faute ! Belle journée.', en: 'Perfect score! What a day.' },
  ],
  resultGood: [
    { fr: 'Très bien !', ja: 'いいね。ほとんど覚えてるよ', frText: 'Très bien. Tu les connais presque tous.', en: 'Nice. You know almost all of them.' },
    { fr: 'Bien joué !', ja: 'あとちょっとで満点だった。おしい', frText: 'Presque parfait. Il s\'en est fallu de peu.', en: 'So close to perfect. Almost!' },
    { fr: 'Super !', ja: 'この調子。まちがえた分はまた出すね', frText: 'Continue comme ça. Les autres reviendront.', en: 'Keep it up. I\'ll bring back the ones you missed.' },
  ],
  resultOk: [
    { fr: 'Pas mal !', ja: '半分は越えたよ。悪くない', frText: 'Plus de la moitié. Pas mal du tout.', en: 'Over half. Not bad at all.' },
    { fr: 'Ça avance !', ja: 'まちがえた単語は、また出すから大丈夫', frText: 'Les mots ratés reviendront, ne t\'en fais pas.', en: 'The ones you missed will come back. No worries.' },
    { fr: 'Courage !', ja: '忘れるのもふつう。そのための復習だからね', frText: 'Oublier, c\'est normal. On révise pour ça.', en: 'Forgetting is normal. That\'s what reviews are for.' },
  ],
  resultLow: [
    { fr: 'Pas de souci !', ja: '今日は手ごわかったね。そういう日もある', frText: 'C\'était coriace aujourd\'hui. Ça arrive.', en: 'Tough one today. Some days are like that.' },
    { fr: 'Ça ira !', ja: 'ぼくもよく忘れるよ。明日またやろう', frText: 'Moi aussi, j\'oublie souvent. On réessaie demain.', en: 'I forget stuff all the time too. Again tomorrow.' },
    { fr: 'Allez !', ja: 'まちがえた分だけ、次は覚えやすいんだって', frText: 'On retient mieux ce qu\'on a raté, paraît-il.', en: 'They say the ones you miss stick better next time.' },
  ],
  mastered: [
    { fr: 'Félicitations !', ja: '{count}語、卒業!もうきみのものだよ', frText: '{count} mots acquis ! Ils sont à toi.', en: '{count} words graduated! They\'re yours now.' },
    { fr: 'Ça y est !', ja: '{count}語おぼえきった。お祝いしよう', frText: '{count} mots maîtrisés. Ça se fête.', en: '{count} words learned for good. Let\'s celebrate.' },
    { fr: 'Bravo !', ja: '{count}語が頭に住みついたね', frText: '{count} mots se sont installés dans ta tête.', en: '{count} words have moved into your head.' },
  ],
  milestone: [
    { fr: 'Quel progrès !', ja: '合計{total}語。けっこうな数だよ、これ', frText: '{total} mots en tout. Ça commence à compter.', en: '{total} words in total. That\'s quite a lot.' },
    { fr: 'Chapeau !', ja: '{total}語に届いた。パリで困らない日も近い', frText: '{total} mots. Bientôt à l\'aise à Paris.', en: '{total} words. Paris is getting easier.' },
    { fr: 'Incroyable !', ja: '{total}語!最初のころを思い出してみて', frText: '{total} mots ! Souviens-toi de tes débuts.', en: '{total} words! Remember when you started?' },
  ],
  hint: [
    { fr: 'Un indice ?', ja: '困ったら「ヒント」。文字数だけこっそり教えるよ', frText: 'Un trou de mémoire ? « Indice » te souffle le nombre de lettres.', en: 'Stuck? “Hint” quietly tells you the number of letters.' },
  ],
  wordAdded: [
    { fr: 'C\'est noté !', ja: 'たしかに預かったよ。あとで出すね', frText: 'Bien reçu. Je te le ressortirai.', en: 'Got it. I\'ll bring it out later.' },
    { fr: 'Merci !', ja: '新しい単語だ。ぼくも一緒に覚える', frText: 'Un nouveau mot. Je l\'apprends avec toi.', en: 'A new word. I\'ll learn it with you.' },
    { fr: 'Voilà !', ja: '単語帳に入れておいたよ', frText: 'Je l\'ai rangé dans ton carnet.', en: 'Put it in your word book.' },
  ],
  backupDone: [
    { fr: 'Ouf !', ja: '書き出せた。これでひと安心', frText: 'C\'est exporté. Me voilà rassuré.', en: 'Exported. What a relief.' },
    { fr: 'Merci !', ja: 'ありがとう。なくなったら悲しいからね', frText: 'Merci. Ce serait triste de tout perdre.', en: 'Thanks. It\'d be sad to lose everything.' },
    { fr: 'C\'est fait !', ja: '保存できたよ。ファイルはなくさないでね', frText: 'C\'est sauvegardé. Ne perds pas le fichier.', en: 'Saved. Don\'t lose the file.' },
  ],
  backupRemind: [
    { fr: 'Dis…', ja: 'ねえ、そろそろ書き出しておかない?', frText: 'Dis, on ferait une sauvegarde ?', en: 'Hey, how about exporting a backup?' },
    { fr: 'Au cas où !', ja: '消えたら泣いちゃうから、念のため保存を', frText: 'Je pleurerais si tout disparaissait. On sauvegarde ?', en: 'I\'d cry if it all vanished. Save a copy?' },
    { fr: 'Petit rappel !', ja: '前の書き出しから、だいぶたってるよ', frText: 'Ça fait un moment depuis la dernière sauvegarde.', en: 'It\'s been a while since the last backup.' },
  ],
  // 記録画面(数字は画面が見せるので、感想だけ)
  statsEmpty: [
    { fr: 'Voyons…', ja: 'まだまっさら。最初の1語から始まるよ', frText: 'Encore tout blanc. Ça commence par un premier mot.', en: 'Still blank. It all starts with one word.' },
    { fr: 'Alors ?', ja: 'ここ、やった分だけにぎやかになるんだ', frText: 'Ici, plus tu révises, plus ça s\'anime.', en: 'This page fills up as you study.' },
  ],
  statsHigh: [
    { fr: 'Pas mal du tout !', ja: '今週、よく合ってるね。ぼくも鼻が高い', frText: 'Beaucoup de bonnes réponses cette semaine. J\'en suis fier.', en: 'Lots right this week. I\'m proud.' },
    { fr: 'Ça roule !', ja: '調子いいね。お茶がおいしい週だ', frText: 'Tu es en forme. Le thé est meilleur cette semaine.', en: 'You\'re on a roll. Tea tastes better this week.' },
    { fr: 'Bien vu !', ja: 'ちゃんと頭に残ってる。積み重ねだね', frText: 'Ça reste bien en tête. C\'est le fruit de la régularité.', en: 'It\'s sticking. That\'s what steady work does.' },
  ],
  statsLow: [
    { fr: 'Ça arrive !', ja: '手ごわい週だったね。まちがえた分は伸びしろ', frText: 'Semaine coriace. Chaque erreur est une marge de progrès.', en: 'Tough week. Every miss is room to grow.' },
    { fr: 'Tranquille !', ja: 'ぼくも昨日のおやつを忘れた。そんなものだよ', frText: 'Moi, j\'ai oublié mon goûter d\'hier. C\'est comme ça.', en: 'I forgot what I ate yesterday. It happens.' },
    { fr: 'Pas grave !', ja: '数字は気にしすぎないで。続けてるのがえらい', frText: 'Ne te fie pas trop aux chiffres. Continuer, c\'est déjà bien.', en: 'Don\'t mind the numbers too much. Showing up is what counts.' },
  ],
  statsSteady: [
    { fr: 'Tiens !', ja: 'こうして見ると、けっこうやってるね', frText: 'Vu comme ça, tu en as fait pas mal.', en: 'Looking at it like this, you\'ve done quite a bit.' },
    { fr: 'Petit à petit !', ja: '少しずつでも、ちゃんと増えてるよ', frText: 'Petit à petit, ça avance vraiment.', en: 'Little by little, it really adds up.' },
    { fr: 'Hmm…', ja: 'グラフを見るの、ぼくけっこう好きなんだ', frText: 'J\'aime bien regarder les graphiques, moi.', en: 'I kind of like looking at charts.' },
  ],
  // 単語一覧
  listTop: [
    { fr: 'Voilà !', ja: '全部で{count}語。けっこう集めたね', frText: '{count} mots en tout. Belle collection.', en: '{count} words in all. Nice collection.' },
    { fr: 'Tiens !', ja: '{count}語あるよ。探しものは上の検索でどうぞ', frText: 'Il y en a {count}. Pour chercher, c\'est en haut.', en: 'There are {count}. Use the search above to find one.' },
    { fr: 'Alors…', ja: '{count}語か。ぼくが番をしておくよ', frText: '{count} mots ? Je monte la garde.', en: '{count} words? I\'ll keep watch over them.' },
  ],
  listFix: [
    { fr: 'Dis…', ja: '直したい単語が{count}語あるよ。ひまなときにね', frText: '{count} mots à corriger. Quand tu auras un moment.', en: '{count} words need fixing. Whenever you have a moment.' },
    { fr: 'Au fait !', ja: '「要修正」が{count}語。上のボタンでまとめて見られるよ', frText: '{count} mots « à corriger ». Le bouton en haut les affiche.', en: '{count} words marked “to fix”. The chip above shows them.' },
  ],
  listEmpty: [
    { fr: 'C\'est vide !', ja: 'まだ空っぽだね。右上の「+ 追加」から入れてみて', frText: 'C\'est encore vide. Ajoute un mot avec le bouton en haut à droite.', en: 'Still empty. Add a word with the button at the top right.' },
  ],
  listNoHit: [
    { fr: 'Hmm…', ja: '見つからないなあ。条件を変えてみる?', frText: 'Je ne trouve rien. On change les critères ?', en: 'Can\'t find anything. Try different filters?' },
    { fr: 'Rien…', ja: 'あれ、いないね。つづりを少し変えてみて', frText: 'Tiens, rien. Essaie une autre orthographe.', en: 'Huh, nothing. Try a different spelling.' },
  ],
  // ── タカピー(鷹の先輩)。一人称は「おれ」、短く言い切る。ほめるときは短く本気で。責めない点はヨコンと同じ ──
  takaStreak: [
    { fr: 'Chapeau.', ja: '{days}日連続か。おれでも感心する', frText: '{days} jours de suite. Même moi, je suis impressionné.', en: '{days} days in a row. Even I\'m impressed.' },
    { fr: 'Pas mal.', ja: '{days}日。帳面に太く書いておいた', frText: '{days} jours. Je l\'ai noté en gras dans mon carnet.', en: '{days} days. I wrote it in bold in my notebook.' },
    { fr: 'Bien.', ja: '{days}日続いたな。ヨコンにも見習わせる', frText: '{days} jours. Yokon devrait en prendre de la graine.', en: '{days} days. Yokon should take notes.' },
  ],
  takaWatch: [
    { fr: 'Allez.', ja: '{days}日続いてる。今日は1語でいい', frText: '{days} jours de suite. Un seul mot suffit aujourd\'hui.', en: '{days} days so far. One word is enough today.' },
    { fr: 'Je regarde.', ja: '上から見てるぞ。{days}日続いてる、今日もいけるな', frText: 'Je te vois d\'en haut. {days} jours, tu peux continuer.', en: 'I\'m watching from up here. {days} days, you\'ve got this.' },
    { fr: 'Tranquille.', ja: '{days}日の記録だ。あせらず1語ずつな', frText: '{days} jours au compteur. Un mot à la fois, sans se presser.', en: 'A {days}-day run. No rush, one word at a time.' },
  ],
  takaMilestone: [
    { fr: 'Pas mal.', ja: '合計{total}語だ。帳面に書いておく', frText: '{total} mots en tout. Je le note dans mon carnet.', en: '{total} words in total. I\'m writing that down.' },
    { fr: 'Chapeau.', ja: '{total}語か。ここまで来るやつは少ない', frText: '{total} mots. Peu de gens arrivent jusque-là.', en: '{total} words. Not many get this far.' },
    { fr: 'Bravo.', ja: '{total}語。ほめるのは苦手だが、見事だ', frText: '{total} mots. Je complimente rarement, mais c\'est remarquable.', en: '{total} words. I don\'t praise easily, but well done.' },
  ],
  takaRecord: [
    { fr: 'Voyons.', ja: '{days}日連続。ちゃんとつけてあるぞ', frText: '{days} jours de suite. Tout est bien noté.', en: '{days} days in a row. It\'s all on record.' },
    { fr: 'C\'est noté.', ja: '記録は全部おれが預かってる。安心しろ', frText: 'Je garde toutes tes notes. Sois tranquille.', en: 'I\'m keeping all your records. Rest easy.' },
    { fr: 'Hmm.', ja: 'いい帳面になってきた。続けろよ', frText: 'Ton carnet prend belle allure. Continue.', en: 'This notebook\'s shaping up nicely. Keep going.' },
  ],
  takaCheer: [
    { fr: 'En avant.', ja: 'よし、今日もいくぞ。おれが見てる', frText: 'Allez, on y va. Je te regarde.', en: 'Right, let\'s go. I\'m watching.' },
    { fr: 'Allez.', ja: '{days}日続いてるやつの顔だな。いけ', frText: 'Tu as la tête de quelqu\'un qui tient depuis {days} jours. Vas-y.', en: 'That\'s the face of a {days}-day streak. Go.' },
    { fr: 'C\'est parti.', ja: '羽を広げて待ってた。{count}語、片づけるぞ', frText: 'Je t\'attendais, ailes déployées. {count} mots, on s\'en occupe.', en: 'Been waiting with my wings out. {count} words, let\'s clear them.' },
  ],
  takaSweets: [
    { fr: 'Bien joué.', ja: '今日のぶんは終わりだ。甘いもの食っていいぞ', frText: 'C\'est fini pour aujourd\'hui. Tu as droit à une douceur.', en: 'Done for today. You\'ve earned something sweet.' },
    { fr: 'Dis…', ja: '終わったな。…ところで、そのケーキは誰のだ', frText: 'C\'est fait. …Au fait, il est à qui, ce gâteau ?', en: 'All done. …By the way, whose cake is that?' },
    { fr: 'Parfait.', ja: '{days}日目も完了。ほうびは甘いものと決まってる', frText: 'Jour {days}, terminé. La récompense, c\'est toujours du sucré.', en: 'Day {days}, done. The reward is always something sweet.' },
  ],
  takaNight: [
    { fr: 'Bonsoir.', ja: 'おれはもう眠い。{days}日の記録、1語だけ頼む', frText: 'J\'ai sommeil. {days} jours au compteur : juste un mot, s\'il te plaît.', en: 'I\'m sleepy. A {days}-day run: just one word, please.' },
    { fr: 'Zzz…', ja: '…ねてない。見守ってるだけだ。1語でいい', frText: '…Je ne dors pas. Je veille. Un mot suffit.', en: '…Not asleep. Just keeping watch. One word will do.' },
    { fr: 'Bonne nuit.', ja: '夜ふかしは苦手なんだ。1語やって、一緒にねよう', frText: 'Je ne suis pas un oiseau de nuit. Un mot, et au lit tous les deux.', en: 'I\'m no night bird. One word, then we both sleep.' },
  ],
  takaPerfect: [
    { fr: 'Quoi ?!', ja: '全問正解だと。…帳面を落としかけた', frText: 'Tout juste ?! …J\'ai failli lâcher mon carnet.', en: 'All correct?! …I nearly dropped my notebook.' },
    { fr: 'Sérieux ?', ja: '1問も落とさなかったのか。やるな', frText: 'Pas une seule erreur ? Pas mal du tout.', en: 'Not a single miss? Not bad at all.' },
    { fr: 'Ça alors.', ja: 'おい、全部合ってるぞ。ヨコン、見たか', frText: 'Dis donc, tout est juste. Yokon, tu as vu ça ?', en: 'Hey, every one\'s right. Yokon, did you see that?' },
  ],
  takaThink: [
    { fr: 'Hmm.', ja: '数字をながめてる。…わるくないな', frText: 'Je regarde les chiffres. …Pas mal.', en: 'Looking over the numbers. …Not bad.' },
    { fr: 'Voyons.', ja: 'どの日もちゃんと来てる。それがいちばん効く', frText: 'Tu es là chaque jour. C\'est ce qui marche le mieux.', en: 'You show up every day. That works best.' },
    { fr: 'Alors…', ja: '次の節目はいつだったか。数えておく', frText: 'C\'est quand, le prochain cap ? Je compte.', en: 'When\'s the next milestone? I\'ll count.' },
  ],
  takaShy: [
    { fr: 'Euh…', ja: 'べつに、毎日見に来てるわけじゃないぞ', frText: 'Ce n\'est pas que je vienne voir tous les jours, hein.', en: 'It\'s not like I check in every day, okay.' },
    { fr: 'Bon…', ja: '{days}日か。…ちょっとうれしい。ちょっとだけだ', frText: '{days} jours. …Ça me fait un peu plaisir. Un peu seulement.', en: '{days} days. …I\'m a little pleased. Only a little.' },
    { fr: 'Hum.', ja: 'ヨコンに「よく見てるね」と言われた。見てない', frText: 'Yokon dit que je te regarde beaucoup. C\'est faux.', en: 'Yokon says I watch you a lot. I don\'t.' },
  ],
};

/** 場面のセリフを1つ選ぶ。seed が同じなら同じ案(ホームは日付、結果発表などは乱数を渡す)。戻り値は [口ぐせ, 文]。 */
export function mascotSay(scene: MascotScene, seed: number, params?: Record<string, string | number>): [string, string] {
  const lines = MASCOT_LINES[scene];
  const line = lines[pickIndex(lines.length, seed)];
  const lang = getLang();
  let text = lang === 'fr' ? line.frText : lang === 'en' ? line.en : line.ja;
  if (params) for (const [k, v] of Object.entries(params)) text = text.replaceAll(`{${k}}`, String(v));
  return [line.fr, text];
}
