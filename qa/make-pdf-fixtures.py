"""Generate intentionally simple, original text-layer QA PDFs, no private data. Requires reportlab."""
from pathlib import Path
from reportlab.pdfgen import canvas
import sys
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
for count in [25,50,100]:
 for double in [False,True]:
  file=out/f'questions-{count}{"-double" if double else ""}.pdf'
  c=canvas.Canvas(str(file),pagesize=(612,792))
  percol=8
  for i in range(count):
   slot=i%(percol*(2 if double else 1))
   if i and slot==0:c.showPage()
   x=36+(306*(slot//percol) if double else 0);y=735-(slot%percol)*76
   c.setFont('Helvetica',10)
   for j,line in enumerate([f'Q{i+1}. Which option is number {i%4+1}?','(a) One','(b) Two','(c) Three','(d) Four']):
    c.drawString(x,y-12*j,line)
  c.save()
 for bad in [False,True] if count==25 else [False]:
  c=canvas.Canvas(str(out/f'solutions-{count}{"-bad" if bad else ""}.pdf'),pagesize=(612,792))
  for i in range(count):
   if i and i%14==0:c.showPage()
   c.setFont('Helvetica',10);y=740-i%14*48
   c.drawString(36,y,f'Q{i+1}.')
   if not(bad and i==count-1):c.drawString(36,y-14,f'Answer: ({"ABCD"[i%4]})')
   c.drawString(36,y-28,'Explanation: Synthetic fixture.')
  c.save()
