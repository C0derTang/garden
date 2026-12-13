/** The daisy's question of the day: everyday curiosity alternating with something deeper. */
const light = [
  "What small thing made you smile today?", "Which everyday object deserves a more exciting name?", "What scent makes a place feel welcoming to you?",
  "What color have you been drawn to lately?", "What’s your favorite way to spend ten free minutes?", "What food would you like to learn to make?",
  "If today’s weather had a personality, what would it be like?", "What small discovery would you recommend to a friend?", "Which sound do you find surprisingly pleasant?",
  "Which game could you happily play again?", "What would you put in a pocket-sized museum of your week?", "Which season has your favorite light?",
  "What skill would you enjoy being only average at?", "What do you notice first in a new place?", "What kind of shop could you browse without buying anything?",
  "Which word is especially fun to say?", "What’s one photo you’d like to take this week?", "If you designed a holiday, what would people celebrate?",
  "What’s your favorite thing to do on a rainy afternoon?", "Which plant would you like to see up close?", "What would you call a playlist for a slow evening?",
  "Which small convenience do you appreciate most?", "What topic could tempt you into a long documentary?", "What food combination do you love that surprises people?",
  "What tiny upgrade would make your favorite spot nicer?", "Which outdoor activity sounds inviting right now?", "What object near you has an interesting texture?",
  "Which story would you like to experience again for the first time?", "What’s the best thing about your favorite time of day?", "What would you like to find at the end of a short walk?",
  "What could you teach someone in five minutes?", "What kind of puzzle do you enjoy figuring out?", "What ordinary moment today would open a good film?",
  "What did you taste today that was worth noticing?", "What’s the last thing that made you laugh out loud?", "What place do you keep meaning to visit?",
  "What’s something beautiful you walked past today?", "Which habit of yours would a stranger find charming?", "What did you enjoy as a child that you’ve stopped doing?",
  "What would a perfect Sunday morning include?", "What’s something you own that has a good story?", "What have you been curious about this week?",
  "What song has been in your head, and why that one?", "What’s a compliment you still remember?", "What would you do with one unexpected free day?",
  "What’s the kindest thing you saw someone do recently?", "What small luxury is worth it to you?", "What’s something you changed your mind about recently?",
  "What made today different from yesterday?", "What are you looking forward to this week?",
];
const deeper = [
  "What quality do you most appreciate in a friend?", "What does a restful day look like for you right now?", "When you feel overwhelmed, what kind of support is easiest to accept?",
  "What small hope do you have for the coming month?", "What have you learned about yourself recently?", "What conversation would you like to have again, differently?",
  "What value would you like to make more room for?", "How do you like to mark a small win?", "What helps you feel heard?",
  "What would you try if you didn’t need to be good at it?", "Which recent choice felt especially like you?", "What could make an ordinary day feel like yours?",
  "What does keeping a promise to yourself look like?", "How do you know when it’s time to take a break?", "What kind of encouragement helps when you’re learning something new?",
  "What would you like your future self to have more time for?", "Which of your strengths are you starting to trust?", "What have you outgrown?",
  "What does fairness look like when two people want different things?", "What brings your attention back to the present?", "What do you need when you go quiet?",
  "What tradition would you like to start?", "What opinion have you become more open-minded about?", "What memory has been visiting you lately?",
  "What’s worth doing slowly?", "What helps you feel at ease in a new group?", "How can you tell when you need company rather than time alone?",
  "What small act of courage would you like to practice?", "What part of you comes out when you feel comfortable?", "What do you care about that you rarely get to explain?",
  "What does generosity look like to you, beyond gifts?", "What helps you settle after a busy day?", "Where in your life do you need more time before answering?",
  "What do you hope stays in your life as things change?", "What kind of compliment is hardest for you to accept?", "Who has shaped how you treat people?",
  "What makes an apology feel real to you?", "What progress have you made that’s easy to overlook?", "What would make asking for help easier?",
  "What would you like to understand about a life different from yours?", "How do you define success when no one is watching?", "Where could you be more playful?",
  "What do you admire in someone who handles disagreement well?", "Which boundary around your time deserves more respect?", "What idea are you holding that isn’t finished yet?",
  "What are you avoiding, and what would the first minute of it look like?", "How do you know when a goal no longer fits you?", "What would you tell yourself a year ago?",
  "What are you carrying that you could put down?", "What would you like to thank yourself for today?",
];
export const questions: readonly string[] = light.flatMap((q, i) => [q, deeper[i]!]);

/** Everyone with the same garden day gets the same question; a hundred days pass before one repeats. */
export function questionFor(gardenDay: string): string {
  const day = Math.round(Date.parse(`${gardenDay}T00:00:00Z`) / 86_400_000);
  return questions[((day % questions.length) + questions.length) % questions.length]!;
}
