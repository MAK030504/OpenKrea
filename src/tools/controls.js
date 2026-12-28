export function option(id, label, values) {
  return (
    '<label>' +
    label +
    '<select id="' +
    id +
    '">' +
    values.map((v) => '<option>' + v + '</option>').join('') +
    '</select></label>'
  )
}
