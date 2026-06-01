import re

with open('frontend/raise-invoice.html', 'r', encoding='utf-8') as f:
    text = f.read()

def fix_async(match):
    full_match = match.group(0)
    
    start_idx = match.start()
    brace_idx = text.find('{', start_idx)
    if brace_idx == -1: return full_match
    
    depth = 0
    i = brace_idx
    in_str = False
    str_char = ''
    while i < len(text):
        c = text[i]
        if in_str:
            if c == '\\': i += 1
            elif c == str_char: in_str = False
        elif c in "'\"`":
            in_str = True
            str_char = c
        elif c == '{': depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                body = text[brace_idx:i+1]
                if 'await ' in body:
                    # check if async is already in the match
                    # Since it might have newlines/spaces before 'function', we should prepend 'async ' right before 'function'
                    if 'async ' not in full_match:
                        return full_match.replace('function', 'async function')
                return full_match
        i += 1
    return full_match

new_text = re.sub(r'(?:^|\n)\s*(?:async\s+)?function\s+\w+\s*\(', fix_async, text)

with open('frontend/raise-invoice.html', 'w', encoding='utf-8') as f:
    f.write(new_text)
print('Fixed async keywords.')
