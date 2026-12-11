export default function DaysTag({ days, status }) {
  if (days === null || days === undefined) {
    return <span className="tag tag-out"><b>–</b><small>no stock</small></span>;
  }

  let big;
  let small;
  if (days < 0) {
    big = -days;
    small = days === -1 ? 'day past' : 'days past';
  } else if (days === 0) {
    big = 'Today';
    small = 'last day';
  } else {
    big = days;
    small = days === 1 ? 'day left' : 'days left';
  }

  return (
    <span className={`tag tag-${status}`}>
      <b>{big}</b>
      <small>{small}</small>
    </span>
  );
}
