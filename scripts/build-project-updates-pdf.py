import re
import textwrap
from pathlib import Path

source = Path('PROJECT_CHANGES.md').read_text(encoding='utf-8-sig')
lines=[]
for raw in source.splitlines():
    line=raw.strip()
    if not line:
        lines.append('')
        continue
    if line.startswith('# '):
        lines.extend(['', line[2:].upper(), ''])
    elif line.startswith('## '):
        lines.extend(['', line[3:], ''])
    elif line.startswith('- '):
        lines.extend(textwrap.wrap('- '+line[2:], width=88, subsequent_indent='  '))
    else:
        line=re.sub(r'`([^`]*)`',r'\1',line)
        line=re.sub(r'\*\*([^*]*)\*\*',r'\1',line)
        lines.extend(textwrap.wrap(line,width=92))

pages=[]
page=[]
for line in lines:
    page.append(line)
    if len(page)>=49:
        pages.append(page);page=[]
if page: pages.append(page)

objects=[]
objects.append(b'<< /Type /Catalog /Pages 2 0 R >>')
objects.append(None)
objects.append(b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
page_ids=[]
for _ in pages:
    page_id=4+len(objects)-3
    stream_id=page_id+1
    page_ids.append(page_id)
    objects.append(None)
    objects.append(None)
objects[1]=f'<< /Type /Pages /Kids [{" ".join(f"{i} 0 R" for i in page_ids)}] /Count {len(pages)} >>'.encode()
for idx,page in enumerate(pages):
    page_id=page_ids[idx];stream_id=page_id+1
    commands=['BT','/F1 10 Tf','55 790 Td','14 TL']
    for i,line in enumerate(page):
        if not line:
            commands.append('T*')
            continue
        if line.isupper() and len(line)>4:
            commands.extend(['/F1 14 Tf', '0 -3 Td'])
        line=line.replace(chr(0x2014),' - ').replace(chr(0x2013),'-').replace(chr(0x00b7),'-').replace(chr(0x2019),"'").replace(chr(0x2192),'->')
        encoded=line.encode('ascii','replace').decode('ascii')
        escaped=encoded.replace('\\','\\\\').replace('(','\\(').replace(')','\\)')
        commands.append(f'({escaped}) Tj')
        commands.append('T*')
        if line.isupper() and len(line)>4:
            commands.append('/F1 10 Tf')
    commands.extend(['ET',f'BT /F1 8 Tf 500 28 Td (Page {idx+1} of {len(pages)}) Tj ET'])
    stream='\n'.join(commands).encode('cp1252','replace')
    objects[page_id-1]=f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents {stream_id} 0 R >>'.encode()
    objects[stream_id-1]=b'<< /Length '+str(len(stream)).encode()+b' >>\nstream\n'+stream+b'\nendstream'

pdf=bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n')
offsets=[0]
for i,obj in enumerate(objects,1):
    offsets.append(len(pdf))
    pdf.extend(f'{i} 0 obj\n'.encode()+obj+b'\nendobj\n')
xref=len(pdf)
pdf.extend(f'xref\n0 {len(objects)+1}\n'.encode())
pdf.extend(b'0000000000 65535 f \n')
for offset in offsets[1:]: pdf.extend(f'{offset:010d} 00000 n \n'.encode())
pdf.extend(f'trailer\n<< /Size {len(objects)+1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode())
Path('Project Updates.pdf').write_bytes(pdf)
print(f'Wrote Project Updates.pdf ({len(pdf)} bytes, {len(pages)} pages)')
