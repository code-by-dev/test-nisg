import re

p = 'frontend/raise-invoice.html'
with open(p, 'r', encoding='utf-8') as f:
    s = f.read()

# Find all occurrences of the sectionInvoice opening
occ_matches = list(re.finditer(r'<div\s+id="sectionInvoice"', s))
if len(occ_matches) <= 1:
    print('No duplicates found, nothing to do')
    exit(0)

# helper to find matching closing </div> for an opening at pos
def find_closing_div(text, open_pos):
    i = open_pos
    depth = 0
    while i < len(text):
        if text.startswith('<div', i):
            depth += 1
            i += 4
            continue
        if text.startswith('</div', i):
            depth -= 1
            i_close = text.find('>', i)
            if depth == 0:
                return i_close + 1 if i_close != -1 else i + 6
            i = i + 6
            continue
        i += 1
    return None

# Build list of blocks
# Build list of blocks
blocks = []
for m in occ_matches:
    start = m.start()
    end = find_closing_div(s, start)
    if end:
        blocks.append((start, end))

if len(blocks) > 1:
    # Keep first block and everything after the last duplicate
    first_end = blocks[0][1]
    last_end = blocks[-1][1]
    new_content = s[:first_end] + s[last_end:]

    with open(p, 'w', encoding='utf-8') as f:
        f.write(new_content)

    print(f'Cleaned duplicates: kept first block ending at {first_end}, removed {len(blocks)-1} duplicate(s).')
else:
    # Fallback simpler strategy if the above robust parsing didn't detect complete blocks
    occ = [m.start() for m in occ_matches]
    if len(occ) > 1:
        second_start = occ[1]
        comment_marker = '<!-- /sectionInvoice -->'
        pos_comment = s.find(comment_marker)
        if pos_comment != -1:
            comment_end = pos_comment + len(comment_marker)
            # keep everything up to second_start (which contains the first instance) and then append the tail after comment_end
            fallback_content = s[:second_start] + s[comment_end:]
            with open(p, 'w', encoding='utf-8') as f:
                f.write(fallback_content)
            print('Fallback cleanup applied: removed duplicates between second occurrence and closing marker.')
        else:
            print('Fallback failed: closing comment marker not found.')
    else:
        print('No complete duplicate blocks found, aborting')

# Fallback simpler strategy if the above did not remove duplicates earlier: remove everything between
# second occurrence start and the closing comment marker, keeping first occurrence and tail.
occ = [m.start() for m in occ_matches]
if len(occ) > 1:
    second_start = occ[1]
    comment_marker = '<!-- /sectionInvoice -->'
    pos_comment = s.find(comment_marker)
    if pos_comment != -1:
        comment_end = pos_comment + len(comment_marker)
        # keep everything up to second_start (which contains the first instance) and then append the tail after comment_end
        fallback_content = s[:second_start] + s[comment_end:]
        with open(p, 'w', encoding='utf-8') as f:
            f.write(fallback_content)
        print('Fallback cleanup applied: removed duplicates between second occurrence and closing marker.')
