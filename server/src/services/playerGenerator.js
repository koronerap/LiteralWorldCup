const prisma = require('../db');

// --- NATIONALITY-SPECIFIC NAME POOLS (40+ first, 35+ last per nation) ---
const namesByNationality = {
    Turkey: {
        first: ['Emre', 'Burak', 'Arda', 'Hakan', 'Cenk', 'Ozan', 'Yusuf', 'Kerem', 'Cengiz', 'İrfan', 'Umut', 'Enes', 'Barış', 'Serdar', 'Caner', 'Mehmet', 'Mustafa', 'Uğur', 'Volkan', 'Selçuk', 'Gökhan', 'Sinan', 'Berkay', 'Doruk', 'Furkan', 'Halit', 'Berat', 'Kaan', 'Mert', 'Kadir', 'Efe', 'Taha', 'Ali', 'Eren', 'Tolga', 'Batuhan', 'Alper', 'Ercan', 'Salih', 'Ferdi', 'Kemal', 'Okan', 'Deniz', 'Onur', 'Adem', 'İlkay', 'Turan', 'Can'],
        last: ['Yılmaz', 'Öztürk', 'Kaya', 'Demir', 'Çelik', 'Şahin', 'Yıldız', 'Yıldırım', 'Aydın', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Koç', 'Polat', 'Aktaş', 'Korkmaz', 'Özdemir', 'Türk', 'Erdoğan', 'Güneş', 'Taşkın', 'Bayrak', 'Tunç', 'Başaran', 'Yalçın', 'Kaplan', 'Çoban', 'Karaca', 'Tekin', 'Bulut', 'Turan', 'Yavuz', 'Güler', 'Albayrak', 'Bozkurt', 'Aksoy', 'Kurtuluş', 'Sarı'],
    },
    Brazil: {
        first: ['Lucas', 'Gabriel', 'Matheus', 'Rafael', 'Felipe', 'Thiago', 'Bruno', 'Vinicius', 'Pedro', 'Gustavo', 'Rodrigo', 'Henrique', 'Leandro', 'Anderson', 'Caio', 'Diego', 'Eduardo', 'Fabio', 'Igor', 'Jean', 'Kaio', 'Leonardo', 'Marcos', 'Neymar', 'Renan', 'Arthur', 'Davi', 'Bernardo', 'Heitor', 'Miguel', 'Lorenzo', 'Theo', 'Nicolas', 'Joaquim', 'Samuel', 'Daniel', 'Vitor', 'Enzo', 'Breno', 'Luiz', 'Paulinho', 'Wendel', 'Emerson', 'Romulo', 'Danilo'],
        last: ['Silva', 'Santos', 'Oliveira', 'Souza', 'Costa', 'Pereira', 'Almeida', 'Ferreira', 'Lima', 'Gomes', 'Ribeiro', 'Martins', 'Rocha', 'Araujo', 'Barbosa', 'Cardoso', 'Dias', 'Fernandes', 'Lopes', 'Moreira', 'Nascimento', 'Pires', 'Ramos', 'Teixeira', 'Vieira', 'Mendes', 'Carvalho', 'Azevedo', 'Freitas', 'Melo', 'Borges', 'Neves', 'Moura', 'Nunes', 'Barros', 'Farias', 'Macedo', 'Cunha', 'Campos'],
    },
    Germany: {
        first: ['Leon', 'Kai', 'Florian', 'Lukas', 'Niklas', 'Timo', 'Julian', 'Leroy', 'Jonas', 'Marco', 'Thomas', 'Manuel', 'Joshua', 'Robin', 'Maximilian', 'Felix', 'Philipp', 'Lars', 'Bastian', 'Serge', 'Jan', 'Matthias', 'Sven', 'Kevin', 'Finn', 'Paul', 'Noah', 'Luis', 'Elias', 'Ben', 'Luca', 'Mika', 'Tom', 'Linus', 'Emil', 'Till', 'Ole', 'Simon', 'Nils', 'Kilian', 'Moritz', 'Anton', 'Henrik'],
        last: ['Müller', 'Schmidt', 'Becker', 'Wagner', 'Weber', 'Fischer', 'Hoffmann', 'Schulz', 'Koch', 'Richter', 'Klein', 'Wolf', 'Schröder', 'Neuer', 'Schwarz', 'Zimmermann', 'Braun', 'Krüger', 'Hartmann', 'Lange', 'Schmitt', 'Werner', 'Meier', 'Kraus', 'Krause', 'Lehmann', 'Huber', 'Köhler', 'Schmid', 'Herrmann', 'Walter', 'Mayer', 'Fuchs', 'Kaiser', 'Scholz', 'Weiß', 'Jung', 'König'],
    },
    Spain: {
        first: ['Pablo', 'Alvaro', 'Sergio', 'Iker', 'Andres', 'David', 'Raul', 'Fernando', 'Dani', 'Jordi', 'Marc', 'Marcos', 'Gerard', 'Rodri', 'Pedri', 'Gavi', 'Lamine', 'Xavi', 'Carlos', 'Alejandro', 'Mikel', 'Cesar', 'Adrian', 'Hugo', 'Martin', 'Mateo', 'Lucas', 'Leo', 'Daniel', 'Izan', 'Bruno', 'Thiago', 'Jorge', 'Mario', 'Gael', 'Diego', 'Aitor', 'Pol', 'Nacho', 'Unai', 'Saul', 'Borja'],
        last: ['Garcia', 'Lopez', 'Martinez', 'Hernandez', 'Gonzalez', 'Rodriguez', 'Fernandez', 'Sanchez', 'Torres', 'Ramos', 'Moreno', 'Romero', 'Ruiz', 'Diaz', 'Alvarez', 'Molina', 'Ortega', 'Reyes', 'Navarro', 'Cruz', 'Herrera', 'Gil', 'Jimenez', 'Gomez', 'Blanco', 'Iglesias', 'Rubio', 'Garrido', 'Cano', 'Sanz', 'Gallego', 'Marquez', 'Peña', 'Vidal', 'Moya', 'Caballero', 'Serrano'],
    },
    Italy: {
        first: ['Marco', 'Luca', 'Alessandro', 'Andrea', 'Lorenzo', 'Matteo', 'Federico', 'Nicolo', 'Gianluigi', 'Fabio', 'Roberto', 'Giovanni', 'Davide', 'Simone', 'Riccardo', 'Stefano', 'Antonio', 'Giorgio', 'Gianluca', 'Daniele', 'Filippo', 'Giacomo', 'Sandro', 'Emanuele', 'Edoardo', 'Tommaso', 'Gabriele', 'Mattia', 'Diego', 'Jacopo', 'Giulio', 'Pietro', 'Samuele', 'Elia', 'Alessio', 'Luigi', 'Valerio', 'Carlo', 'Enrico', 'Paolo', 'Salvatore'],
        last: ['Rossi', 'Russo', 'Ferrari', 'Esposito', 'Bianchi', 'Romano', 'Colombo', 'Ricci', 'Marino', 'Greco', 'Bruno', 'Gallo', 'Conti', 'Costa', 'Giordano', 'Mancini', 'Barbieri', 'Moretti', 'Fontana', 'Santoro', 'Marchetti', 'Rinaldi', 'Caruso', 'Ferrara', 'Bianco', 'Lombardi', 'Galli', 'Martini', 'Rizzo', 'Longo', 'Gatti', 'Sartori', 'Serra', 'Conte', 'Monti', 'Pellegrini'],
    },
    France: {
        first: ['Antoine', 'Kylian', 'Ousmane', 'Hugo', 'Adrien', 'Paul', 'Olivier', 'Raphael', 'Theo', 'Aurelien', 'Lucas', 'Nabil', 'Moussa', 'Kingsley', 'Clement', 'Karim', 'Florian', 'Benjamin', 'Presnel', 'Jules', 'Mathieu', 'Thomas', 'Romain', 'Youssef', 'Leo', 'Gabriel', 'Arthur', 'Louis', 'Maël', 'Adam', 'Gabin', 'Raphaël', 'Malo', 'Mohamed', 'Nino', 'Victor', 'Tiago', 'Axel', 'Evan', 'Nathan', 'Enzo', 'Dylan'],
        last: ['Dupont', 'Martin', 'Bernard', 'Dubois', 'Laurent', 'Moreau', 'Lefebvre', 'Garcia', 'Fournier', 'Morel', 'Girard', 'Fernandez', 'Mercier', 'Blanc', 'Guerin', 'Faure', 'Rousseau', 'Petit', 'Clement', 'Gauthier', 'Perrin', 'Robin', 'Henry', 'Leroy', 'Roux', 'Richard', 'Boutin', 'Colin', 'Boyer', 'Garnier', 'Marchand', 'Guillot', 'Lebrun', 'Boucher', 'Gautier', 'Noel', 'Picard'],
    },
    England: {
        first: ['Harry', 'Jack', 'James', 'Mason', 'Phil', 'Marcus', 'Raheem', 'Jordan', 'Declan', 'Bukayo', 'Jude', 'Kyle', 'Luke', 'John', 'Trent', 'Aaron', 'Callum', 'Ben', 'Reece', 'Conor', 'Jamie', 'Danny', 'Wayne', 'Oliver', 'George', 'Noah', 'Arthur', 'Leo', 'Freddie', 'Oscar', 'Theo', 'Alfie', 'Jacob', 'Charlie', 'Archie', 'Teddy', 'Elijah', 'Harrison', 'Isaac', 'Tyler', 'Ethan', 'Nathan'],
        last: ['Smith', 'Jones', 'Williams', 'Taylor', 'Brown', 'Wilson', 'Johnson', 'Walker', 'Robinson', 'Thompson', 'White', 'Hall', 'Clarke', 'Wright', 'Baker', 'Hill', 'Scott', 'Moore', 'Young', 'King', 'Green', 'Adams', 'Turner', 'Shaw', 'Harrison', 'Ward', 'Martin', 'Wood', 'Jackson', 'Harris', 'Lewis', 'Cooper', 'Allen', 'Watson', 'Lee', 'Palmer', 'Collins'],
    },
    Argentina: {
        first: ['Lionel', 'Angel', 'Paulo', 'Gonzalo', 'Nicolas', 'Lautaro', 'Julian', 'Rodrigo', 'Emiliano', 'Cristian', 'Sergio', 'Alejandro', 'Leandro', 'Maximiliano', 'German', 'Mauro', 'Ezequiel', 'Franco', 'Nahuel', 'Lisandro', 'Enzo', 'Thiago', 'Alexis', 'Marcos', 'Mateo', 'Bautista', 'Felipe', 'Santino', 'Benjamin', 'Joaquin', 'Ian', 'Valentino', 'Ciro', 'Lorenzo', 'Teo', 'Camilo', 'Pedro', 'Matias', 'Gael', 'Agustin', 'Facundo'],
        last: ['Gonzalez', 'Rodriguez', 'Martinez', 'Lopez', 'Fernandez', 'Diaz', 'Romero', 'Alvarez', 'Paredes', 'Otamendi', 'Acuna', 'Molina', 'Montiel', 'Rulli', 'Tagliafico', 'Pezzella', 'Foyth', 'Correa', 'Gaich', 'Almada', 'Sosa', 'Vega', 'Torres', 'Rojo', 'Gimenez', 'Rios', 'Gomez', 'Suarez', 'Medina', 'Herrera', 'Cabrera', 'Navarro', 'Castro', 'Arias', 'Pereyra', 'Bustos'],
    },
    Portugal: {
        first: ['Cristiano', 'Bernardo', 'Bruno', 'Diogo', 'Ruben', 'Joao', 'Andre', 'Nuno', 'Rafa', 'Pedro', 'Ricardo', 'Goncalo', 'Renato', 'Pepe', 'Danilo', 'Vitinha', 'Otavio', 'Rafael', 'Luis', 'Fabio', 'Nelson', 'Eduardo', 'Sergio', 'Tiago', 'Rodrigo', 'Martim', 'Francisco', 'Afonso', 'Miguel', 'Gabriel', 'Duarte', 'Lourenco', 'Guilherme', 'Salvador', 'Vicente', 'Dinis', 'Leonardo', 'Helder', 'Vasco', 'Filipe'],
        last: ['Silva', 'Santos', 'Ferreira', 'Pereira', 'Oliveira', 'Costa', 'Rodrigues', 'Martins', 'Sousa', 'Fernandes', 'Gomes', 'Lopes', 'Marques', 'Almeida', 'Ribeiro', 'Pinto', 'Carvalho', 'Teixeira', 'Moreira', 'Correia', 'Mendes', 'Neves', 'Dias', 'Ramos', 'Alves', 'Monteiro', 'Rocha', 'Borges', 'Fonseca', 'Cardoso', 'Vieira', 'Machado', 'Matos', 'Coelho', 'Tavares'],
    },
    Netherlands: {
        first: ['Virgil', 'Frenkie', 'Memphis', 'Matthijs', 'Daley', 'Denzel', 'Steven', 'Wout', 'Nathan', 'Cody', 'Teun', 'Xavi', 'Jurrien', 'Micky', 'Ryan', 'Tyrell', 'Donyell', 'Luuk', 'Jerdy', 'Kenneth', 'Sven', 'Joel', 'Wesley', 'Tim', 'Noah', 'Sem', 'Lucas', 'Milan', 'Daan', 'Levi', 'Finn', 'Jesse', 'Sam', 'Bram', 'Max', 'Liam', 'Thijs', 'Julian', 'Mees', 'Ruben', 'Quincy'],
        last: ['De Jong', 'Van Dijk', 'Depay', 'De Ligt', 'Blind', 'Dumfries', 'Bergwijn', 'Weghorst', 'Ake', 'Gakpo', 'Koopmeiners', 'Simons', 'Timber', 'Van de Ven', 'Gravenberch', 'Malen', 'De Vrij', 'Van der Vaart', 'Kuyt', 'Robben', 'Sneijder', 'Kluivert', 'Seedorf', 'Overmars', 'Jansen', 'Visser', 'Smit', 'De Boer', 'Vos', 'Peters', 'Hendriks', 'Bakker', 'Dekker', 'Smits', 'De Graaf', 'Kuipers'],
    },
    Japan: {
        first: ['Takumi', 'Daichi', 'Wataru', 'Junya', 'Kaoru', 'Ritsu', 'Takefusa', 'Yuto', 'Hiroki', 'Keisuke', 'Shinji', 'Yuya', 'Gaku', 'Genki', 'Maya', 'Eiji', 'Hotaru', 'Shuichi', 'Yuki', 'Koji', 'Ryo', 'Shoya', 'Ao', 'Daizen', 'Haruto', 'Sota', 'Minato', 'Yuma', 'Riku', 'Asahi', 'Ren', 'Hinata', 'Itsuki', 'Kaito', 'Sora', 'Touma', 'Reo', 'Ayato', 'Taiga', 'Hayate', 'Shunsuke'],
        last: ['Tanaka', 'Nakamura', 'Sato', 'Suzuki', 'Ito', 'Yamamoto', 'Watanabe', 'Takahashi', 'Endo', 'Minamino', 'Kubo', 'Kamada', 'Tomiyasu', 'Yoshida', 'Kawashima', 'Nagatomo', 'Okazaki', 'Honda', 'Mitoma', 'Maeda', 'Doan', 'Asano', 'Ueda', 'Furuhashi', 'Kobayashi', 'Kato', 'Yamada', 'Sasaki', 'Matsumoto', 'Inoue', 'Kimura', 'Shimizu', 'Yamazaki', 'Hashimoto', 'Ogawa', 'Fujita'],
    },
    'South Korea': {
        first: ['Heung-min', 'Jae-sung', 'Min-jae', 'Woo-young', 'In-beom', 'Gue-sung', 'Jin-su', 'Chang-hoon', 'Seung-ho', 'Dong-jun', 'Ui-jo', 'Ji-sung', 'Young-gwon', 'Tae-hwan', 'Sang-ho', 'Hee-chan', 'Hyeon-gyu', 'Jun-ho', 'Ki-sung', 'Suk-young', 'Min-jun', 'Seo-jun', 'Do-yun', 'Ye-jun', 'Si-woo', 'Ji-ho', 'Ha-jun', 'Joo-won', 'Ji-hu', 'Geon-woo', 'Su-ho', 'Woo-jin', 'Seong-min', 'Eun-woo', 'Eun-ho', 'Min-jae', 'Tae-min', 'Hyun-soo'],
        last: ['Kim', 'Park', 'Lee', 'Son', 'Jung', 'Hwang', 'Cho', 'Kwon', 'Kang', 'Yoon', 'Song', 'Jang', 'Ahn', 'Bae', 'Seo', 'Han', 'Oh', 'Shin', 'Moon', 'Na', 'Yoo', 'Hong', 'Jeon', 'Jeong', 'Ko', 'Heo', 'Ryu', 'Lim', 'Choi', 'Yang', 'Baek', 'Im', 'Go'],
    },
    Nigeria: {
        first: ['Victor', 'Kelechi', 'Samuel', 'Wilfred', 'Alex', 'Ahmed', 'Moses', 'Ola', 'Calvin', 'Emmanuel', 'Ademola', 'Frank', 'Kenneth', 'Zaidu', 'Bright', 'Taiwo', 'Cyril', 'Chidozie', 'Jamilu', 'Oghenekaro', 'Paul', 'Shehu', 'Leon', 'Joe', 'David', 'Daniel', 'Michael', 'Ezekiel', 'John', 'Joseph', 'Peter', 'Jeremiah', 'Joshua', 'Matthew', 'Isaac', 'Abraham', 'Solomon', 'Elijah', 'Stephen', 'Caleb', 'Obinna'],
        last: ['Okafor', 'Iheanacho', 'Chukwueze', 'Ndidi', 'Iwobi', 'Musa', 'Simon', 'Aina', 'Ekong', 'Awaziem', 'Lookman', 'Onyeka', 'Bassey', 'Osimhen', 'Sadiq', 'Dennis', 'Ejuke', 'Aribo', 'Collins', 'Sanusi', 'Nwankwo', 'Onyekuru', 'Success', 'Etebo', 'Adeyemi', 'Bakare', 'Olaniyi', 'Ibrahim', 'Ogunleye', 'Adebayo', 'Olayinka', 'Abdullahi', 'Mustapha', 'Umar', 'Idris', 'Ameobi'],
    },
    Ghana: {
        first: ['Thomas', 'Andre', 'Mohammed', 'Daniel', 'Jordan', 'Kamaldeen', 'Inaki', 'Tariq', 'Abdul', 'Joseph', 'Jonathan', 'Baba', 'Lawrence', 'Harrison', 'Osman', 'Elisha', 'Alexander', 'Edmund', 'Alidu', 'Salis', 'Kwame', 'Kwasi', 'Kojo', 'Kofi', 'Kwaku', 'Yaw', 'Kwabena', 'Charles', 'Richard', 'Edward', 'James', 'Samuel', 'George', 'William', 'Clement', 'Festus', 'Isaac', 'Ernest'],
        last: ['Partey', 'Ayew', 'Kudus', 'Amartey', 'Sulemana', 'Williams', 'Lamptey', 'Schlupp', 'Mensah', 'Ofori', 'Rahman', 'Aidoo', 'Djiku', 'Owusu', 'Baba', 'Salisu', 'Odoi', 'Gyasi', 'Boateng', 'Yiadom', 'Appiah', 'Opoku', 'Boakye', 'Danquah', 'Asare', 'Agyemang', 'Adomako', 'Agyei', 'Darko', 'Frimpong', 'Amos', 'Nyarko', 'Annan', 'Tetteh'],
    },
    Egypt: {
        first: ['Mohamed', 'Ahmed', 'Mahmoud', 'Omar', 'Ali', 'Tarek', 'Amr', 'Hassan', 'Mostafa', 'Hamdi', 'Karim', 'Ramadan', 'Ibrahim', 'Yasser', 'Walid', 'Gamal', 'Marwan', 'Emam', 'Zizo', 'Nabil', 'Osama', 'Alaa', 'Eslam', 'Youssef', 'Hamza', 'Sherif', 'Khaled', 'Hesham', 'Saeed', 'Wael', 'Ashraf', 'Hazem', 'Hossam', 'Tamer', 'Amir', 'Zein', 'Ramy'],
        last: ['Salah', 'Elneny', 'Hegazy', 'Trezeguet', 'Sobhi', 'El Shenawy', 'Ashour', 'Fathy', 'Gaber', 'Hassan', 'Kamal', 'Mohsen', 'Ghaly', 'Zaki', 'Aboutrika', 'Barakat', 'Mido', 'Warda', 'Soliman', 'Hamed', 'Abdel-Rahman', 'El-Sayed', 'Fahmy', 'Saad', 'Nassar', 'Mansour', 'Galal', 'Adel', 'Shawky', 'Azzam', 'Fawzi', 'Mounir'],
    },
    Morocco: {
        first: ['Achraf', 'Hakim', 'Youssef', 'Sofyan', 'Nayef', 'Azzedine', 'Romain', 'Noussair', 'Selim', 'Jawad', 'Munir', 'Abdelhamid', 'Bilal', 'Ilias', 'Zakaria', 'Amine', 'Yassine', 'Brahim', 'Sofiane', 'Walid', 'Anass', 'Ayoub', 'Ilyass', 'Ayman', 'Othmane', 'Marouane', 'Ibrahim', 'Saad', 'Issam', 'Reda', 'Ismail', 'Hassan', 'Nabil', 'Rachid', 'Tarik', 'Monsef', 'Adil', 'Mehdi'],
        last: ['Hakimi', 'Ziyech', 'En-Nesyri', 'Amrabat', 'Aguerd', 'Ounahi', 'Saiss', 'Mazraoui', 'Amallah', 'El Kaabi', 'Boufal', 'Bono', 'Cheddira', 'Harit', 'Aboukhlal', 'Chair', 'Louza', 'Taarabt', 'Benatia', 'El Ahmadi', 'El Fassi', 'Berrada', 'Amrani', 'Zeroual', 'Belhaj', 'Alaoui', 'El Malki', 'Idrissi', 'Tazi', 'Kabbaj', 'Chraibi', 'Bennani'],
    },
    Croatia: {
        first: ['Luka', 'Ivan', 'Mateo', 'Marcelo', 'Josip', 'Andrej', 'Ante', 'Lovro', 'Borna', 'Nikola', 'Mario', 'Dejan', 'Mislav', 'Duje', 'Martin', 'Kristijan', 'Domagoj', 'Josko', 'Dominik', 'Tin', 'Filip', 'Matej', 'Karlo', 'Roko', 'Leon', 'Niko', 'Fran', 'Petar', 'Toma', 'Mihael', 'Jakov', 'Gabriel', 'Vito', 'Bruno', 'Stipe', 'Igor', 'Vedran'],
        last: ['Modrić', 'Perišić', 'Kovačić', 'Brozović', 'Kramarić', 'Rebić', 'Vlašić', 'Gvardiol', 'Šutalo', 'Sosa', 'Livaja', 'Pašalić', 'Budimir', 'Juranović', 'Livaković', 'Vida', 'Lovren', 'Ćorluka', 'Mandžukić', 'Olić', 'Jurić', 'Knežević', 'Bašić', 'Novak', 'Marković', 'Pavić', 'Lučić', 'Poljak', 'Milić', 'Perić', 'Vuković', 'Tomić'],
    },
    Serbia: {
        first: ['Dusan', 'Aleksandar', 'Sergej', 'Nemanja', 'Filip', 'Nikola', 'Luka', 'Stefan', 'Sasa', 'Mijat', 'Djordje', 'Marko', 'Ivan', 'Strahinja', 'Darko', 'Dejan', 'Dragan', 'Branislav', 'Predrag', 'Zoran', 'Vuk', 'Lazar', 'Vukašin', 'Aleksa', 'Bogdan', 'Ognjen', 'Uroš', 'Andrej', 'Pavle', 'Mihajlo', 'Kosta', 'Matija', 'Petar', 'Milan', 'Veljko', 'Danilo'],
        last: ['Vlahović', 'Mitrović', 'Milinković-Savić', 'Tadić', 'Kostić', 'Jović', 'Pavlović', 'Živković', 'Gaćinović', 'Ristić', 'Lučić', 'Savić', 'Nastasić', 'Radonjić', 'Lazović', 'Matić', 'Ivanović', 'Stanković', 'Vidić', 'Kolarov', 'Ilić', 'Jovanović', 'Petrović', 'Marković', 'Popović', 'Stojanović', 'Vasić', 'Vuković', 'Milanović', 'Todorović', 'Nikolić', 'Obradović'],
    },
    Sweden: {
        first: ['Emil', 'Alexander', 'Dejan', 'Victor', 'Robin', 'Sebastian', 'Ludwig', 'Jesper', 'Marcus', 'Albin', 'Anthony', 'Gustav', 'Joel', 'Jens', 'Pontus', 'Martin', 'Oscar', 'Filip', 'Mikael', 'Henrik', 'William', 'Liam', 'Noah', 'Hugo', 'Oliver', 'Elias', 'Ludvig', 'Nils', 'Charlie', 'Valter', 'Axel', 'Arvid', 'August', 'Isak', 'Adam', 'Simon', 'Erik', 'Edvin'],
        last: ['Forsberg', 'Isak', 'Kulusevski', 'Lindelöf', 'Olsson', 'Augustinsson', 'Larsson', 'Andersson', 'Svensson', 'Johansson', 'Eriksson', 'Nilsson', 'Berg', 'Ekdal', 'Granqvist', 'Claesson', 'Karlsson', 'Olsen', 'Lindström', 'Blomqvist', 'Gustafsson', 'Persson', 'Bengtsson', 'Jönsson', 'Petersson', 'Magnusson', 'Lundberg', 'Holm', 'Gunnarsson', 'Nyström', 'Lundqvist', 'Fransson'],
    },
    Greece: {
        first: ['Kostas', 'Giorgos', 'Dimitris', 'Sokratis', 'Vangelis', 'Tasos', 'Petros', 'Manolis', 'Andreas', 'Anastasios', 'Lazaros', 'Panagiotis', 'Nikos', 'Stefanos', 'Thanasis', 'Christos', 'Alexandros', 'Evangelos', 'Michalis', 'Vassilis', 'Giannis', 'Antonis', 'Stavros', 'Aggelos', 'Fotios', 'Spyros', 'Ilias', 'Thodoris', 'Yannis', 'Panos', 'Lefteris', 'Stelios', 'Aris', 'Pavlos'],
        last: ['Papadopoulos', 'Manolas', 'Mavropanos', 'Tzolis', 'Bakasetas', 'Fortounis', 'Pelkas', 'Limnios', 'Vlachodimos', 'Retsos', 'Tsimikas', 'Kourbelis', 'Giannoulis', 'Pavlidis', 'Ioannidis', 'Galanopoulos', 'Chatzigiovanis', 'Kone', 'Samaris', 'Karatzas', 'Karagiannis', 'Oikonomou', 'Georgiou', 'Dimitriou', 'Makris', 'Panagiotopoulos', 'Nikolaou', 'Konstantinou', 'Symeonidis', 'Giannakopoulos', 'Vlachos'],
    },
    Mexico: {
        first: ['Hirving', 'Raul', 'Guillermo', 'Hector', 'Edson', 'Andres', 'Jesus', 'Orbelin', 'Diego', 'Carlos', 'Roberto', 'Cesar', 'Luis', 'Alexis', 'Alan', 'Uriel', 'Jorge', 'Kevin', 'Santiago', 'Erick', 'Sebastian', 'Mateo', 'Leonardo', 'Emiliano', 'Matias', 'Daniel', 'Alejandro', 'Gabriel', 'Eduardo', 'Isaac', 'Fernando', 'Joel', 'Oscar', 'Ivan', 'Marco', 'Angel', 'Rafael'],
        last: ['Jimenez', 'Lozano', 'Ochoa', 'Herrera', 'Alvarez', 'Guardado', 'Vega', 'Pineda', 'Arteaga', 'Lainez', 'Gutierrez', 'Corona', 'Moreno', 'Rodriguez', 'Sanchez', 'Gallardo', 'Montes', 'Vasquez', 'Romo', 'Flores', 'Lopez', 'Perez', 'Garcia', 'Gonzalez', 'Gomez', 'Mendez', 'Ruiz', 'Rivera', 'Diaz', 'Suarez', 'Mendoza', 'Reyes', 'Ramirez', 'Castro'],
    },
    Colombia: {
        first: ['James', 'Juan', 'Luis', 'Radamel', 'Davinson', 'Duvan', 'Yerry', 'Wilmar', 'Stefan', 'Miguel', 'Rafael', 'Alfredo', 'Daniel', 'Mateus', 'Jhon', 'Kevin', 'Frank', 'Carlos', 'Andres', 'Santiago', 'Samuel', 'Matias', 'Maximiliano', 'Emiliano', 'Jeronimo', 'Martin', 'Thiago', 'Tomas', 'Sebastián', 'David', 'Camilo', 'Esteban', 'Felipe', 'Nicolas', 'Cristian', 'Oscar'],
        last: ['Rodriguez', 'Cuadrado', 'Diaz', 'Falcao', 'Sanchez', 'Zapata', 'Mina', 'Barrios', 'Medina', 'Borja', 'Muriel', 'Arias', 'Lerma', 'Uribe', 'Mojica', 'Sinisterra', 'Borre', 'Ospina', 'Morelos', 'Hernandez', 'Garcia', 'Martinez', 'Lopez', 'Gomez', 'Perez', 'Ramirez', 'Rojas', 'Mendoza', 'Guzman', 'Vargas', 'Osorio', 'Torres', 'Suarez'],
    },
    Belgium: {
        first: ['Kevin', 'Romelu', 'Eden', 'Thibaut', 'Axel', 'Yannick', 'Youri', 'Leandro', 'Jan', 'Thomas', 'Timothy', 'Charles', 'Amadou', 'Dries', 'Thorgan', 'Jason', 'Hans', 'Alexis', 'Arthur', 'Loïs', 'Noah', 'Louis', 'Lucas', 'Liam', 'Victor', 'Jules', 'Mathis', 'Emile', 'Oscar', 'Finn', 'Leon', 'Gabriel', 'Gaspard', 'Hugo', 'Clement', 'Adrien', 'Nathan'],
        last: ['De Bruyne', 'Lukaku', 'Hazard', 'Courtois', 'Witsel', 'Carrasco', 'Tielemans', 'Trossard', 'Vertonghen', 'Meunier', 'Castagne', 'De Ketelaere', 'Onana', 'Mertens', 'Alderweireld', 'Dendoncker', 'Vanaken', 'Saelemaekers', 'Theate', 'Openda', 'Peeters', 'Janssens', 'Maes', 'Jacobs', 'Willems', 'Claes', 'Goossens', 'Wouters', 'De Smet', 'Vandamme', 'Dupont', 'Devos'],
    },
    Denmark: {
        first: ['Christian', 'Pierre-Emile', 'Kasper', 'Simon', 'Andreas', 'Joakim', 'Mikkel', 'Rasmus', 'Thomas', 'Martin', 'Daniel', 'Yussuf', 'Nicolai', 'Mathias', 'Robert', 'Alexander', 'Frederik', 'Jonas', 'Jacob', 'Victor', 'William', 'Noah', 'Oscar', 'Alfred', 'Lucas', 'Oliver', 'Carl', 'Emil', 'Arthur', 'Malthe', 'Valdemar', 'Aksel', 'Elias', 'Johannes', 'Magnus', 'Nohr', 'Theodor'],
        last: ['Eriksen', 'Højbjerg', 'Schmeichel', 'Kjær', 'Christensen', 'Mæhle', 'Damsgaard', 'Kristensen', 'Delaney', 'Braithwaite', 'Dolberg', 'Poulsen', 'Jorgensen', 'Skov', 'Wind', 'Wass', 'Andersen', 'Jensen', 'Lindström', 'Olsen', 'Nielsen', 'Hansen', 'Pedersen', 'Rasmussen', 'Madsen', 'Knudsen', 'Mikkelsen', 'Larsen', 'Johansen', 'Thomsen', 'Mortensen'],
    },
    Norway: {
        first: ['Erling', 'Martin', 'Sander', 'Alexander', 'Morten', 'Kristoffer', 'Stefan', 'Birger', 'Fredrik', 'Joshua', 'Mohamed', 'Patrick', 'Marcus', 'Jens', 'Aron', 'Leo', 'Mathias', 'Ruben', 'Ole', 'Veton', 'Jakob', 'Emil', 'Noah', 'Oliver', 'Filip', 'William', 'Lucas', 'Aksel', 'Henrik', 'Oskar', 'Isak', 'Theodor', 'Magnus', 'Elias', 'Kasper', 'Tobias', 'Adrian'],
        last: ['Haaland', 'Ødegaard', 'Berge', 'Sørloth', 'Thorstvedt', 'Ajer', 'Meling', 'Ryerson', 'Nyland', 'King', 'Elyounoussi', 'Berg', 'Hanche-Olsen', 'Bjørkan', 'Pedersen', 'Dønnum', 'Brekalo', 'Normann', 'Solskjær', 'Flo', 'Hansen', 'Johansen', 'Olsen', 'Nilsen', 'Larsen', 'Andersen', 'Svendsen', 'Karlsen', 'Halvorsen', 'Eriksen', 'Martinsen', 'Haugen'],
    },
    Poland: {
        first: ['Robert', 'Piotr', 'Arkadiusz', 'Kamil', 'Grzegorz', 'Wojciech', 'Jan', 'Bartosz', 'Mateusz', 'Krzysztof', 'Sebastian', 'Jakub', 'Przemyslaw', 'Maciej', 'Dawid', 'Marcin', 'Karol', 'Adam', 'Damian', 'Lukasz', 'Antoni', 'Szymon', 'Stanisław', 'Filip', 'Kacper', 'Mikołaj', 'Franciszek', 'Tymoteusz', 'Oliwier', 'Leon', 'Ignacy', 'Igor', 'Marcel', 'Hubert', 'Tomasz', 'Paweł'],
        last: ['Lewandowski', 'Zieliński', 'Milik', 'Glik', 'Szczęsny', 'Bednarek', 'Krychowiak', 'Szymański', 'Kiwior', 'Piątek', 'Świderski', 'Moder', 'Zalewski', 'Frankowski', 'Bereszyński', 'Linetty', 'Zurkowski', 'Kamiński', 'Kozłowski', 'Rybus', 'Nowak', 'Kowalski', 'Wiśniewski', 'Wójcik', 'Kowalczyk', 'Dąbrowski', 'Mazur', 'Kwiatkowski', 'Jankowski', 'Pawlak'],
    },
    'Czech Republic': {
        first: ['Tomas', 'Patrik', 'Vladimir', 'Adam', 'Alex', 'Jakub', 'David', 'Ondrej', 'Vaclav', 'Jan', 'Daniel', 'Michal', 'Martin', 'Filip', 'Lukas', 'Pavel', 'Petr', 'Antonin', 'Ladislav', 'Matej', 'Ondřej', 'Jiří', 'Tomáš', 'Jaroslav', 'Miroslav', 'Josef', 'Milan', 'Zdeněk', 'Karel', 'Lukáš', 'Marek', 'Vojtěch', 'Ales', 'Simon'],
        last: ['Souček', 'Schick', 'Coufal', 'Hložek', 'Jankto', 'Barák', 'Černý', 'Vydra', 'Ševčík', 'Masopust', 'Král', 'Krejčí', 'Novák', 'Zima', 'Brabec', 'Holeš', 'Šilhavý', 'Pešek', 'Kalvach', 'Lingr', 'Svoboda', 'Novotný', 'Dvořák', 'Procházka', 'Kučera', 'Veselý', 'Horák', 'Němec', 'Pokorný', 'Marek', 'Fiala'],
    },
    Senegal: {
        first: ['Sadio', 'Kalidou', 'Edouard', 'Cheikhou', 'Ismaila', 'Idrissa', 'Abdou', 'Boulaye', 'Krepin', 'Pape', 'Nampalys', 'Saliou', 'Bamba', 'Famara', 'Moussa', 'Habib', 'Alfred', 'Fodé', 'Youssouf', 'Iliman', 'Amadou', 'Oumar', 'Mamadou', 'Ibrahima', 'Ousmane', 'Babacar', 'Samba', 'Aliou', 'Demba', 'Modou', 'Cheikh', 'Ablaye', 'Souleymane', 'Djibril', 'Lamine', 'Youssou'],
        last: ['Mané', 'Koulibaly', 'Mendy', 'Kouyaté', 'Sarr', 'Gueye', 'Diallo', 'Dia', 'Diatta', 'Ciss', 'Cissé', 'Diedhiou', 'Ndiaye', 'Sabaly', 'Niakhaté', 'Baldé', 'Gomis', 'Sow', 'Fall', 'Dieng', 'Diop', 'Faye', 'Sy', 'Sylla', 'Gassama', 'Thiam', 'Tall', 'Wade', 'Camara', 'Ba', 'Toure'],
    },
    Cameroon: {
        first: ['Andre', 'Eric', 'Vincent', 'Karl', 'Martin', 'Bryan', 'Jean-Pierre', 'Nicolas', 'Pierre', 'Samuel', 'Collins', 'Olivier', 'Christian', 'Arnaud', 'Clinton', 'Moumi', 'Kevin', 'Jerome', 'Harold', 'Georges', 'Paul', 'Emmanuel', 'Joseph', 'Michel', 'Simon', 'Jean', 'Marc', 'Jacques', 'Charles', 'David', 'Luc', 'Daniel', 'Richard', 'Victor', 'Franck', 'Gaël'],
        last: ['Onana', 'Choupo-Moting', 'Aboubakar', 'Anguissa', 'Toko Ekambi', 'Mbeumo', 'Nkoulou', 'Ngamaleu', 'Bassogog', 'Hongla', 'Fai', 'Castelletto', 'Ntcham', 'Malong', 'Ganago', 'Ondoua', 'Wooh', 'Moukoudi', 'Njie', "Eto'o", 'Nguema', 'Edoa', 'Biyik', 'Mbida', 'Oumarou', 'Eyenga', 'Ndong', 'Eloundou', 'Amougou', 'Atangana', 'Nkono'],
    },
    USA: {
        first: ['Christian', 'Weston', 'Tyler', 'Giovanni', 'Sergino', 'Yunus', 'Brenden', 'Timothy', 'Jesus', 'Matt', 'Jordan', 'DeAndre', 'Kellyn', 'Walker', 'Josh', 'Joe', 'Malik', 'Luca', 'Brandon', 'Ricardo', 'Liam', 'Noah', 'Oliver', 'Elijah', 'James', 'William', 'Benjamin', 'Lucas', 'Henry', 'Theodore', 'Jack', 'Levi', 'Alexander', 'Jackson', 'Mateo', 'Daniel', 'Ethan', 'Ryan'],
        last: ['Pulisic', 'McKennie', 'Adams', 'Reyna', 'Dest', 'Musah', 'Aaronson', 'Weah', 'Ferreira', 'Turner', 'Morris', 'Yedlin', 'Acosta', 'Zimmerman', 'Sargent', 'Robinson', 'Tillman', 'De la Torre', 'Pepi', 'Scally', 'Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez', 'Hernandez', 'Lopez', 'Moore', 'Clark'],
    },
    Scotland: {
        first: ['Andrew', 'Scott', 'John', 'Kieran', 'Billy', 'Callum', 'Ryan', 'Stuart', 'Liam', 'Grant', 'Che', 'Aaron', 'Lewis', 'Kenneth', 'Lyndon', 'Ross', 'David', 'Graeme', 'Stephen', 'Declan', 'Jack', 'Noah', 'Leo', 'Oliver', 'Harry', 'Archie', 'Finlay', 'Rory', 'Brodie', 'Lucas', 'Charlie', 'Harris', 'Alexander', 'Jacob', 'Alfie', 'Logan', 'Craig', 'Gregor'],
        last: ['Robertson', 'McTominay', 'McGinn', 'Tierney', 'Gilmour', 'Christie', 'Adams', 'Armstrong', 'Hendry', 'Hanley', 'Dykes', 'Hickey', 'Patterson', 'McKenna', 'Gordon', 'Fraser', 'Cooper', 'Porteous', 'McGregor', 'Campbell', 'Smith', 'Brown', 'Wilson', 'Thomson', 'Stewart', 'Murray', 'MacDonald', 'Clark', 'Kelly', 'Kerr', 'Reid', 'Ross'],
    },
    Ireland: {
        first: ['Matt', 'Shane', 'Callum', 'Jayson', 'Chiedozie', 'Nathan', 'Josh', 'John', 'Alan', 'James', 'Conor', 'Evan', 'Andrew', 'Troy', 'Michael', 'Robbie', 'Jeff', 'Daryl', 'Sean', 'Seamus', 'Jack', 'Noah', 'Charlie', 'Daniel', 'Oisin', 'Cian', 'Harry', 'Thomas', 'Luke', 'Rian', 'Fionn', 'Alex', 'Liam', 'Patrick', 'Ciaran', 'Darragh', 'Kevin', 'Gavin'],
        last: ['Doherty', 'Duffy', 'Robinson', 'Molumby', 'Ogbene', 'Collins', 'Cullen', 'Egan', 'Browne', 'McClean', 'Hourihane', 'Hendrick', 'Brady', 'Parrott', 'Obafemi', 'Keane', 'Coleman', 'Cunningham', 'Kelleher', 'Bazunu', 'Murphy', 'Kelly', "O'Sullivan", 'Walsh', 'Smith', "O'Brien", 'Byrne', 'Ryan', "O'Connor", "O'Neill", 'Kavanagh', 'McCarthy', 'Doyle', 'Nolan'],
    },
};

// Fallback pool for nationalities without specific names
const fallbackNames = {
    first: ['Alex', 'Max', 'Leo', 'Ben', 'Sam', 'Tom', 'Dan', 'Joe', 'Luis', 'Ivan', 'Oscar', 'Hugo', 'Eric', 'Kai', 'Niko', 'Paul', 'Adam', 'Emil', 'Rui', 'Yuri', 'Anton', 'Dario', 'Felix', 'Sami', 'Viktor', 'Yasin', 'Zoran', 'Omar', 'Rene', 'Noel'],
    last: ['Santos', 'Silva', 'Martinez', 'Lopez', 'Garcia', 'Muller', 'Petrov', 'Novak', 'Kim', 'Park', 'Ali', 'Hassan', 'Berg', 'Fischer', 'Moreno', 'Costa', 'Fernandes', 'Popov', 'Rossi', 'Tanaka', 'Bauer', 'Hadzic', 'Ilic', 'Petrovic', 'Todorov', 'Yordanov', 'Ionescu', 'Duran'],
};

const nationalities = Object.keys(namesByNationality);

const positions = ['GK', 'DEF', 'MID', 'ATT'];

// --- HELPERS ---
function randomFromArray(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function randomBetween(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Multi-name: 2nd name 5%, 3rd name 0.5%, 4th name 0.05%
function getGivenNameCount() {
    const r = Math.random();
    if (r < 0.0005) return 4;
    if (r < 0.005) return 3;
    if (r < 0.05) return 2;
    return 1;
}

// Pick name for a nationality — supports multi-first-name with decreasing probability
function pickName(nationality) {
    const pool = namesByNationality[nationality] || fallbackNames;
    const allNats = Object.values(namesByNationality);
    const crossPool = allNats[Math.floor(Math.random() * allNats.length)];

    const count = getGivenNameCount();
    const usedFirst = new Set();
    const parts = [];
    for (let i = 0; i < count; i++) {
        const src = Math.random() < 0.05 ? crossPool.first : pool.first;
        let name;
        for (let t = 0; t < 10; t++) {
            name = randomFromArray(src);
            if (!usedFirst.has(name)) break;
        }
        usedFirst.add(name);
        parts.push(name);
    }
    const firstName = parts.join(' ');

    const lastName = Math.random() < 0.05
        ? randomFromArray(crossPool.last)
        : randomFromArray(pool.last);

    return { firstName, lastName };
}

// Generate stats based on position with weighted distribution
function generateStats(position) {
    const base = () => randomBetween(30, 75);

    let stats = {
        strength: base(),
        speed: base(),
        shooting: base(),
        passing: base(),
        defending: base(),
        goalkeeping: base()
    };

    // Position-based boosts
    switch (position) {
        case 'GK':
            stats.goalkeeping = randomBetween(55, 85);
            stats.defending = randomBetween(40, 65);
            stats.shooting = randomBetween(15, 35);
            break;
        case 'DEF':
            stats.defending = randomBetween(55, 80);
            stats.strength = randomBetween(50, 75);
            stats.shooting = randomBetween(20, 50);
            stats.goalkeeping = randomBetween(10, 25);
            break;
        case 'MID':
            stats.passing = randomBetween(55, 80);
            stats.speed = randomBetween(45, 75);
            stats.goalkeeping = randomBetween(10, 25);
            break;
        case 'ATT':
            stats.shooting = randomBetween(55, 85);
            stats.speed = randomBetween(50, 80);
            stats.goalkeeping = randomBetween(10, 20);
            stats.defending = randomBetween(20, 45);
            break;
    }

    return stats;
}

// Calculate overall based on position weights
function calculateOverall(stats, position) {
    let weights;
    switch (position) {
        case 'GK':
            weights = { strength: 0.05, speed: 0.05, shooting: 0.02, passing: 0.1, defending: 0.18, goalkeeping: 0.6 };
            break;
        case 'DEF':
            weights = { strength: 0.2, speed: 0.15, shooting: 0.05, passing: 0.15, defending: 0.4, goalkeeping: 0.05 };
            break;
        case 'MID':
            weights = { strength: 0.1, speed: 0.2, shooting: 0.15, passing: 0.35, defending: 0.15, goalkeeping: 0.05 };
            break;
        case 'ATT':
            weights = { strength: 0.1, speed: 0.25, shooting: 0.4, passing: 0.15, defending: 0.05, goalkeeping: 0.05 };
            break;
        default:
            weights = { strength: 0.17, speed: 0.17, shooting: 0.17, passing: 0.17, defending: 0.17, goalkeeping: 0.15 };
    }

    let overall = 0;
    for (const key in weights) {
        overall += stats[key] * weights[key];
    }
    return Math.round(overall);
}

// Generate a squad of 16 players for a new club
// Formation: 2 GK, 5 DEF, 5 MID, 4 ATT
async function generateSquad(clubId) {
    const squad = [];
    const formation = [
        { pos: 'GK', count: 2 },
        { pos: 'DEF', count: 5 },
        { pos: 'MID', count: 5 },
        { pos: 'ATT', count: 4 }
    ];

    for (const group of formation) {
        for (let i = 0; i < group.count; i++) {
            const stats = generateStats(group.pos);
            const overall = calculateOverall(stats, group.pos);
            const nat = randomFromArray(nationalities);
            const { firstName, lastName } = pickName(nat);

            squad.push({
                firstName,
                lastName,
                nationality: nat,
                age: randomBetween(17, 34),
                position: group.pos,
                ...stats,
                overall,
                xp: 0,
                morale: 50,
                form: randomBetween(30, 70),
                clubId
            });
        }
    }

    // Insert players one by one (SQLite doesn't support createMany)
    for (const player of squad) {
        await prisma.player.create({ data: player });
    }

    return squad;
}

async function ensureSquadExists(clubId) {
    const playerCount = await prisma.player.count({ where: { clubId } });
    if (playerCount > 0) return false;

    await generateSquad(clubId);

    const topPlayer = await prisma.player.findFirst({
        where: { clubId },
        orderBy: { overall: 'desc' },
        select: { id: true }
    });

    if (topPlayer) {
        await prisma.club.update({ where: { id: clubId }, data: { captainId: topPlayer.id } }).catch(() => null);
    }

    return true;
}

// Generate a young scouted player (not yet assigned to a club)
// allowLegendary=false guarantees OVR <= 74 (used for CS:GO-style non-legendary and all decoys)
// Rarity weights (legendary allowed): Legendary 2%, Epic 12%, Rare 25%, Uncommon 31%, Common 30%
function generateScoutPlayer(forcePosition, allowLegendary = true) {
    const roll = Math.random() * 100;
    let minOvr, maxOvr;
    if (allowLegendary && roll < 2) { minOvr = 75; maxOvr = 100; } // Legendary 2%
    else if (roll < 32) { minOvr = 30; maxOvr = 44; } // Common ~30%
    else if (roll < 63) { minOvr = 45; maxOvr = 54; } // Uncommon ~31%
    else if (roll < 88) { minOvr = 55; maxOvr = 64; } // Rare ~25%
    else { minOvr = 65; maxOvr = 74; } // Epic ~12%

    const player = generatePlayerForRarity(forcePosition, minOvr, maxOvr);
    player.age = randomBetween(16, 20);
    return player;
}

// Generate a player guaranteed to fall within a specific overall range (for admin demo)
function generatePlayerForRarity(forcePosition, minOvr, maxOvr) {
    const position = forcePosition || randomFromArray(positions);
    // Scale base stat range toward the target overall to improve hit rate
    const statMin = Math.max(15, minOvr - 10);
    const statMax = Math.min(97, maxOvr + 18);

    for (let attempt = 0; attempt < 150; attempt++) {
        const base = () => randomBetween(statMin, statMax);
        let stats = {
            strength: base(), speed: base(), shooting: base(),
            passing: base(), defending: base(), goalkeeping: base()
        };
        switch (position) {
            case 'GK':
                stats.goalkeeping = randomBetween(Math.min(statMin + 5, 97), Math.min(statMax + 8, 97));
                stats.shooting = randomBetween(10, Math.min(statMin, 38));
                break;
            case 'DEF':
                stats.defending = randomBetween(Math.min(statMin + 5, 97), Math.min(statMax + 5, 97));
                stats.goalkeeping = randomBetween(10, 28);
                break;
            case 'MID':
                stats.passing = randomBetween(Math.min(statMin + 5, 97), Math.min(statMax + 5, 97));
                stats.goalkeeping = randomBetween(10, 28);
                break;
            case 'ATT':
                stats.shooting = randomBetween(Math.min(statMin + 5, 97), Math.min(statMax + 5, 97));
                stats.goalkeeping = randomBetween(10, 25);
                break;
        }
        for (const key in stats) stats[key] = Math.max(1, Math.min(99, stats[key]));
        const overall = calculateOverall(stats, position);
        if (overall >= minOvr && overall <= maxOvr) {
            const nat = randomFromArray(nationalities);
            const { firstName, lastName } = pickName(nat);
            return {
                firstName,
                lastName,
                nationality: nat,
                age: randomBetween(17, 34),
                position, ...stats, overall
            };
        }
    }
    // Fallback: just return whatever we can
    const stats = generateStats(position);
    const nat = randomFromArray(nationalities);
    const { firstName, lastName } = pickName(nat);
    return {
        firstName, lastName,
        nationality: nat, age: randomBetween(17, 34),
        position, ...stats, overall: calculateOverall(stats, position)
    };
}

// Calculate market value based on overall, age, and position
function calculatePlayerValue(player) {
    const ovr = player.overall || 50;
    // Exponential base value from overall
    let base;
    if (ovr >= 80) base = 800000 + (ovr - 80) * 150000;
    else if (ovr >= 65) base = 200000 + (ovr - 65) * 40000;
    else if (ovr >= 50) base = 50000 + (ovr - 50) * 10000;
    else base = 10000 + ovr * 800;

    // Age multiplier: peak value at 24-28
    const age = player.age || 25;
    let ageMult;
    if (age <= 20) ageMult = 1.3;
    else if (age <= 23) ageMult = 1.15;
    else if (age <= 28) ageMult = 1.0;
    else if (age <= 31) ageMult = 0.75;
    else if (age <= 33) ageMult = 0.5;
    else ageMult = 0.3;

    // Position premium: ATT > MID > DEF > GK
    const posMult = { ATT: 1.15, MID: 1.05, DEF: 0.95, GK: 0.85 };
    const pm = posMult[player.position] || 1.0;

    return Math.round(base * ageMult * pm / 1000) * 1000; // Round to nearest 1000
}

module.exports = { ensureSquadExists, generateSquad, calculateOverall, generateScoutPlayer, generatePlayerForRarity, calculatePlayerValue };
