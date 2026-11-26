// The main's reasons (an English error message for the code), for the person, in plain words;
// any other goes as it is (already short: "color: no !important in the format").
const REASONS = [[/the file and the live page differ here/, "This part no longer matches the file"],
  [/([\w-]+: )?not a value the app writes/, "$1not a value the app writes"],
  [/<(\w+)> holds text/, "<$1> holds text: nothing goes in beside it"],
  [/<(\w+)> cannot move/, "<$1> cannot move"],
  [/<(\w+)> cannot be deleted/, "<$1> cannot be deleted"],
  [/<(\w+)> is implicit/, "<$1> is not written in the file"],
  [/does not keep <(\w+)> there, in <(\w+)>/, "the browser does not allow <$1> inside <$2>"],
  [/<(\w+)> takes no children/, "<$1> takes no children"],
  [/<(\w+)> has no end tag/, "<$1> has no end tag in the file"],
  [/into itself/, "cannot move it into itself"],
  [/nothing goes beside <(\w+)>/, "nothing goes beside <$1>"],
  [/inside an instance of ([\w-]+)/, "Inside an instance of $1: change it in the component"]];
export const refusal = (e) => {
  const [re, text] = REASONS.find(([re]) => re.test(e)) ?? [];
  return re ? e.match(re)[0].replace(re, text) : e;
};
