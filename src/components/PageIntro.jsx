/* The soft rose banner that opens a page: a way back, a small status pill, a big title and a line of help. */
export function PageIntro({ back, backLabel = "Back", pill, title, sub }) {
  return (
    <div className="pageintro">
      <div className="row between">
        <a className="textlink" href={back} onClick={back ? undefined : (e) => { e.preventDefault(); history.back(); }}>← {backLabel}</a>
        {pill && <span className="livepill"><i /> {pill}</span>}
      </div>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </div>
  );
}
