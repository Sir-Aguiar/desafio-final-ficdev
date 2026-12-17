"""Generate isolated Compose config using only synthetic local credentials."""
import argparse
import json
import re
import secrets
import subprocess
from pathlib import Path


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--directory', default='backend/.tmp/entrega')
    parser.add_argument('--dockerhub-n8n', action='store_true')
    args = parser.parse_args()
    repo = Path(__file__).resolve().parent.parent
    target = (repo / args.directory).resolve()
    if not target.is_relative_to((repo / 'backend/.tmp').resolve()):
        raise SystemExit('Use um diretorio dentro de backend/.tmp')
    target.mkdir(parents=True, exist_ok=True)
    env_file = target / 'smoke.env'
    previous = {}
    if env_file.exists():
        for line in env_file.read_text(encoding='utf-8-sig').splitlines():
            if re.match(r'^[A-Z0-9_]+=', line):
                key, value = line.split('=', 1)
                previous[key] = value
    lines = []
    for line in (repo / '.env.example').read_text(encoding='utf-8').splitlines():
        if re.match(r'^[A-Z0-9_]+=$', line):
            key = line[:-1]
            line += previous.get(key) or secrets.token_hex(32)
        lines.append(line)
    extra = {
        'CHATBOT_API_TOKEN': previous.get('CHATBOT_API_TOKEN', ''),
        'WA_N8N_HEADER_KEY': previous.get('WA_N8N_HEADER_KEY', ''),
        'SMTP_URL': 'smtp://mailpit:1025', 'SMTP_REQUIRE_TLS': 'false',
        'MAIL_FROM': 'no-reply@example.test', 'APP_PUBLIC_URL': 'http://localhost:13000',
        'SUPERSET_EMBED_ORIGINS': 'http://localhost:13000',
        'SUPERSET_PUBLIC_URL': 'http://localhost:18088',
    }
    for key in ('CHATBOT_API_TOKEN', 'WA_N8N_HEADER_KEY'):
        if not re.fullmatch(r'[a-fA-F0-9]{64}', extra[key]):
            extra[key] = secrets.token_hex(32)
    env_file.write_text('\n'.join(lines + [f'{key}={value}' for key, value in extra.items()]) + '\n', encoding='utf-8')
    result = subprocess.check_output([
        'docker', 'compose', '-p', 'kev-delivery-smoke', '--env-file', str(env_file),
        '--profile', 'superset', '--profile', 'email-local', 'config', '--format', 'json',
    ], cwd=repo)
    config = json.loads(result.decode('utf-8-sig'))
    ports = {'postgres': 15435, 'redis-1': 16385, 'frontend': 13000, 'n8n': 15678, 'superset': 18088}
    for name, service in config['services'].items():
        service['restart'] = 'no'
        for port in service.get('ports', []):
            port['published'] = str((28025 if int(port['target']) == 8025 else 21025) if name == 'mailpit' else ports[name])
        if name in ('backend-node', 'backend-python'):
            service['ports'] = [{'target': 3000 if name == 'backend-node' else 8000,
                                 'published': '13001' if name == 'backend-node' else '18000',
                                 'host_ip': '127.0.0.1', 'protocol': 'tcp'}]
            service['environment']['OPENAI_API_KEY'] = 'fixture-local-only'
            service['environment']['OPENAI_BASE_URL'] = 'http://embedding-falso:18089/v1'
    config['services']['embedding-falso'] = {
        'image': 'kev-delivery-smoke-backend-python',
        'command': ['python', '/fixture.py'], 'restart': 'no', 'networks': {'api': None},
        'volumes': [{'type': 'bind', 'source': str(repo / 'docker/embedding-falso.py'),
                     'target': '/fixture.py', 'read_only': True}],
    }
    if args.dockerhub_n8n:
        config['services']['n8n']['image'] = 'n8nio/n8n:3.5.6'
    output = target / 'compose.json'
    output.write_text(json.dumps(config, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Compose isolado: {output}')
    print('Credenciais sinteticas em smoke.env; nenhuma chave externa foi carregada.')


if __name__ == '__main__':
    main()
